import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runAgentTask, syncTask } from './delegate-tasks.mjs'

const baseUrl = 'http://localhost:3010'
const input = { job: '2026-11-11-example', taskId: 'T1', state: 'draft', title: 'Example', prompt: 'Read AGENTS.md and implement only T1. Report results for review.' }
function transport(initial = null) {
  let task = initial
  const calls = []
  return { calls, fetch: async (url, options) => {
    calls.push({ url, ...options })
    const pathname = new URL(url).pathname
    if (options.method === 'GET' && pathname === '/api/tasks') {
      const archived = new URL(url).searchParams.get('archive') === 'archived'
      return Response.json({ ok: true, data: { items: task && Boolean(task.archivedAt) === archived ? [task] : [], totalPages: 1 } })
    }
    if (options.method !== 'GET') task = { ...task, ...JSON.parse(options.body), id: 'id-1', ticketKey: 'TASK-1', version: (task?.version ?? 0) + 1 }
    return Response.json({ ok: true, data: task })
  } }
}

test('create then inspect and update reuse one ticket and preserve version guard', async () => {
  const tx = transport()
  const first = await syncTask(input, { baseUrl, ...tx })
  assert.equal(first.action, 'created')
  const inspected = await syncTask({ ...input, action: 'inspect' }, { baseUrl, ...tx })
  assert.equal(inspected.task.version, 1)
  await assert.rejects(syncTask({ ...input, state: 'running' }, { baseUrl, ...tx }), /VERSION_REQUIRED/)
  const second = await syncTask({ ...input, state: 'running', expectedVersion: 1 }, { baseUrl, ...tx })
  assert.equal(second.id, first.id)
  assert.equal(second.version, 2)
  assert.equal(tx.calls.filter(c => c.method === 'POST').length, 1)
})

test('done requires verified evidence and reopening requires explicit flag', async () => {
  const tx = transport()
  await assert.rejects(syncTask({ ...input, state: 'done' }, { baseUrl, ...tx }), /DONE_REQUIRES/)
  await syncTask({ ...input, state: 'done', verified: true, evidence: 'review passed' }, { baseUrl, ...tx })
  const inspected = await syncTask({ ...input, action: 'inspect' }, { baseUrl, ...tx })
  await assert.rejects(syncTask({ ...input, state: 'running', expectedVersion: inspected.task.version }, { baseUrl, ...tx }), /EXPLICIT_REOPEN/)
})

test('no remote cookie transport and no silent create retry after timeout', async () => {
  await assert.rejects(syncTask(input, { baseUrl: 'https://evil.test' }), /LOCAL_TASKS/)
  let writes = 0
  const tx = transport()
  const send = async (url, options) => {
    if (options.method === 'POST') { writes++; throw new Error('timeout') }
    return tx.fetch(url, options)
  }
  await assert.rejects(syncTask(input, { baseUrl, fetch: send }), /timeout/)
  assert.equal(writes, 1)
})

test('API auth failures stop without trying another identity or endpoint', async () => {
  let count = 0
  await assert.rejects(syncTask(input, { baseUrl, fetch: async () => { count++; return new Response(null, { status: 403 }) } }), /TASKS_HTTP_403/)
  assert.equal(count, 1)
})

test('a bearer token is sent without the broader cookie session', async () => {
  const tx = transport()
  await syncTask(input, { baseUrl, ...tx, token: 'test-fixture', cookie: 'ignored-cookie' })
  assert.ok(tx.calls.every(call => call.headers.Authorization === 'Bearer test-fixture'))
  assert.ok(tx.calls.every(call => !Object.hasOwn(call.headers, 'Cookie')))
})

test('unlinked tickets never mutate', async () => {
  const tx = transport({ id: 'id-1', description: 'manual ticket', version: 1 })
  await assert.rejects(syncTask({ ...input, expectedVersion: 1 }, { baseUrl, ...tx }), /REFERENCE_MISMATCH/)
  assert.equal(tx.calls.filter(c => c.method !== 'GET').length, 0)
})

test('Description is the exact execution prompt and assignment is sent separately', async () => {
  const tx = transport()
  await syncTask({ ...input, assignedAgent: 'claude' }, { baseUrl, ...tx })
  const payload = JSON.parse(tx.calls.find(c => c.method === 'POST').body)
  assert.equal(payload.description, input.prompt)
  assert.equal(payload.assignedAgent, 'claude')
  assert.ok(tx.calls.some(c => c.url.includes('pageSize=50')))
})

test('agent reads prompt by key, claims a version, then submits for review', async () => {
  const calls = []
  const task = { id: '1', ticketKey: 'TASK-001', assignedAgent: 'codex', status: 'to_do', version: 1, description: 'Implement the brief' }
  const send = async (url, options) => {
    calls.push({ url, ...options })
    if (url.endsWith('/claim')) { task.status = 'in_progress'; task.version++ }
    if (url.endsWith('/comments')) { task.version++; return Response.json({ ok: true, data: { version: task.version } }) }
    if (options.method === 'PATCH') { task.status = JSON.parse(options.body).status; task.version++ }
    return Response.json({ ok: true, data: { ...task } })
  }
  const options = { baseUrl, fetch: send }
  const got = await runAgentTask({ action: 'get', ticketKey: 'TASK-001', agent: 'codex' }, options)
  assert.equal(got.prompt, 'Implement the brief')
  await assert.rejects(runAgentTask({ action: 'start', ticketKey: 'TASK-001', agent: 'claude', expectedVersion: 1 }, options), /ASSIGNED_TO_ANOTHER/)
  await runAgentTask({ action: 'start', ticketKey: 'TASK-001', agent: 'codex', expectedVersion: 1 }, options)
  const result = await runAgentTask({ action: 'report', ticketKey: 'TASK-001', agent: 'codex', expectedVersion: 2, report: 'Implemented, tests passed; ready for review.' }, options)
  assert.equal(result.task.status, 'in_review')
  assert.ok(!calls.some(c => c.body?.includes('"status":"done"')))
})
