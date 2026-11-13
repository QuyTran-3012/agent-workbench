import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runAgentTask, syncTask } from './delegate-tasks.mjs'
import { validateTasksIdentity } from './tasks-auth.mjs'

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

test('a session cookie is sent for tasks authentication', async () => {
  const tx = transport()
  await syncTask(input, { baseUrl, ...tx, cookie: 'better-auth.session_token=test-fixture' })
  assert.ok(tx.calls.every(call => call.headers.Cookie === 'better-auth.session_token=test-fixture'))
  assert.ok(tx.calls.every(call => !Object.hasOwn(call.headers, 'Authorization')))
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

test('reviewer review flow: executor cannot get/start other agent tasks, reviewer can review, approve and reject', async () => {
  const calls = []
  const task = {
    id: 't-55',
    ticketKey: 'TASK-055',
    assignedAgent: 'antigravity',
    status: 'in_review',
    version: 3,
    description: 'Implement feature X',
    comments: [{ body: '[antigravity]\nDone implementation' }],
    history: {
      items: [
        { field: 'status', oldValue: 'to_do', newValue: 'in_progress', metadata: { agent: 'antigravity' } },
        { field: 'status', oldValue: 'in_progress', newValue: 'in_review', metadata: { agent: 'antigravity' } },
      ],
    },
  }
  const send = async (url, options) => {
    calls.push({ url, ...options })
    if (url.endsWith('/review')) {
      const payload = JSON.parse(options.body)
      if (payload.action === 'claim') {
        const prev = task.assignedAgent
        task.assignedAgent = payload.agent
        task.version++
        task.history.items.unshift({
          field: 'assignedAgent',
          oldValue: prev,
          newValue: payload.agent,
          metadata: { executorAgent: prev },
        })
      } else if (payload.action === 'approve') {
        task.status = 'done'
        task.version++
      } else if (payload.action === 'reject') {
        task.status = 'to_do'
        const executor = task.history.items.find(e => e.field === 'assignedAgent' && e.oldValue)?.oldValue ?? 'antigravity'
        task.assignedAgent = executor
        task.version++
      }
      return Response.json({ ok: true, data: { ...task } })
    }
    return Response.json({ ok: true, data: { ...task } })
  }
  const options = { baseUrl, fetch: send }

  // 1. Executor Codex tries to get/claim Antigravity task -> REJECTED
  await assert.rejects(
    runAgentTask({ action: 'get', ticketKey: 'TASK-055', agent: 'codex' }, options),
    /ASSIGNED_TO_ANOTHER_AGENT/
  )
  await assert.rejects(
    runAgentTask({ action: 'start', ticketKey: 'TASK-055', agent: 'codex', expectedVersion: 3 }, options),
    /ASSIGNED_TO_ANOTHER_AGENT/
  )

  // 2. Reviewer Codex receives task for review -> reassigns to Codex, keeps Antigravity as executor in history
  const reviewResult = await runAgentTask({ action: 'review', ticketKey: 'TASK-055', agent: 'codex', expectedVersion: 3 }, options)
  assert.equal(reviewResult.task.assignedAgent, 'codex')
  assert.equal(reviewResult.executor, 'antigravity')
  assert.equal(reviewResult.prompt, 'Implement feature X')
  assert.equal(task.version, 4)

  // 3. Reviewer Codex rejects review with reason -> status becomes to_do, assigned back to Antigravity
  await assert.rejects(
    runAgentTask({ action: 'reject', ticketKey: 'TASK-055', agent: 'codex', expectedVersion: 4, reason: '' }, options),
    /REVIEW_REASON_REQUIRED/
  )
  const rejectResult = await runAgentTask({
    action: 'reject',
    ticketKey: 'TASK-055',
    agent: 'codex',
    expectedVersion: 4,
    reason: 'Tests need fixing in module X',
  }, options)
  assert.equal(rejectResult.rejected, true)
  assert.equal(rejectResult.returnedTo, 'antigravity')
  assert.equal(task.status, 'to_do')
  assert.equal(task.assignedAgent, 'antigravity')
  assert.equal(task.version, 5)

  // 4. Executor Antigravity fixes and resubmits to in_review
  task.status = 'in_review'
  task.version = 6

  // 5. Reviewer Codex claims review again and approves
  await runAgentTask({ action: 'review', ticketKey: 'TASK-055', agent: 'codex', expectedVersion: 6 }, options)
  assert.equal(task.assignedAgent, 'codex')
  assert.equal(task.version, 7)

  const approveResult = await runAgentTask({
    action: 'approve',
    ticketKey: 'TASK-055',
    agent: 'codex',
    expectedVersion: 7,
    evidence: 'All tests pass cleanly',
  }, options)
  assert.equal(approveResult.approved, true)
  assert.equal(task.status, 'done')
  assert.equal(task.assignedAgent, 'codex')
  assert.equal(task.version, 8)
})

test('syncTask accepts hyphenated taskId and rejects invalid taskId formats', async () => {
  const tx1 = transport()
  // Valid hyphenated task IDs
  await syncTask({ ...input, taskId: 'R06-T1' }, { baseUrl, ...tx1 })
  const post1 = JSON.parse(tx1.calls.find(c => c.method === 'POST').body)
  assert.equal(post1.title, '[R06-T1] Example')

  const tx2 = transport()
  await syncTask({ ...input, taskId: 'T-TOK' }, { baseUrl, ...tx2 })
  const post2 = JSON.parse(tx2.calls.find(c => c.method === 'POST').body)
  assert.equal(post2.title, '[T-TOK] Example')

  // Invalid task IDs
  await assert.rejects(syncTask({ ...input, taskId: 'invalid taskId' }, { baseUrl, ...tx1 }), /INVALID_DELEGATE_REFERENCE/)
  await assert.rejects(syncTask({ ...input, taskId: 'r06-t1' }, { baseUrl, ...tx1 }), /INVALID_DELEGATE_REFERENCE/)
  await assert.rejects(syncTask({ ...input, taskId: '' }, { baseUrl, ...tx1 }), /INVALID_DELEGATE_REFERENCE/)
})

test('syncTask includes caller labels and deduplicates labels properly', async () => {
  const tx = transport()
  await syncTask({ ...input, labels: ['repo-audit-2026-11-12', 'custom-tag', 'custom-tag', 'delegation'] }, { baseUrl, ...tx })
  const post = JSON.parse(tx.calls.find(c => c.method === 'POST').body)
  assert.ok(post.labels.includes('delegation'))
  assert.ok(post.labels.includes('repo-audit-2026-11-12'))
  assert.ok(post.labels.includes('custom-tag'))
  // Ensure deduplication
  const customTagCount = post.labels.filter(l => l === 'custom-tag').length
  assert.equal(customTagCount, 1)
  const delegationCount = post.labels.filter(l => l === 'delegation').length
  assert.equal(delegationCount, 1)
})

test('validateTasksIdentity validates session identity and handles rejection', async () => {
  function fakeFetch(data, status = 200) {
    return async () => new Response(JSON.stringify({ ok: status < 400, data }), { status, headers: { 'Content-Type': 'application/json' } })
  }

  const sessionIdentity = { role: 'session', permissions: ['planner', 'reviewer', 'executor'], user: { id: 'u1' } }
  const id1 = await validateTasksIdentity('valid-cookie', 'planner', baseUrl, { fetch: fakeFetch(sessionIdentity) })
  assert.equal(id1.role, 'session')

  const id2 = await validateTasksIdentity('valid-cookie', 'codex', baseUrl, { fetch: fakeFetch(sessionIdentity) })
  assert.equal(id2.role, 'session')

  await assert.rejects(
    validateTasksIdentity('invalid-cookie', 'planner', baseUrl, { fetch: fakeFetch(null, 403) }),
    /TASKS_TOKEN_REJECTED/
  )
})


