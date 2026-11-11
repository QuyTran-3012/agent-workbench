import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const statuses = { draft: 'backlog', pending: 'to_do', running: 'in_progress', review: 'in_review', done: 'done', blocked: 'to_do' }

// Transport is injectable so the same tool can use a signed-in browser fetch.
// No credentials are stored in plans, config, request files, or output.
export async function syncTask(input, { baseUrl, fetch: send = fetch, cookie } = {}) {
  const base = new URL(baseUrl)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || base.protocol !== 'http:') throw new Error('LOCAL_TASKS_URL_REQUIRED')
  if (!/^[a-z0-9][a-z0-9-]*$/.test(input.job ?? '') || !/^T[1-9]\d*$/.test(input.taskId ?? '')) throw new Error('INVALID_DELEGATE_REFERENCE')
  if (!Object.hasOwn(statuses, input.state)) throw new Error('INVALID_DELEGATE_STATE')
  const reference = `delegate:${input.job}:${input.taskId}`
  const label = `delegate-${createHash('sha256').update(reference).digest('hex').slice(0, 24)}`
  async function call(path, method = 'GET', payload) {
    const response = await send(new URL(path, base.origin).href, {
      method, redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { Origin: base.origin, ...(payload ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    })
    // Do not echo server text, request payloads, or cookies in errors.
    if (!response.ok) throw new Error(`TASKS_HTTP_${response.status}`)
    const value = await response.json()
    if (!value.ok) throw new Error('TASKS_INVALID_RESPONSE')
    return value.data
  }
  const matches = []
  for (const archive of ['active', 'archived']) {
    let page = 1
    let totalPages = 1
    do {
      const value = await call(`/api/tasks?label=${label}&archive=${archive}&page=${page}&pageSize=100`)
      matches.push(...value.items)
      totalPages = value.totalPages
      if (!Number.isInteger(totalPages) || totalPages > 1000) throw new Error('TASKS_INVALID_PAGINATION')
      page++
    } while (page <= totalPages)
  }
  if (matches.length > 1) throw new Error('DUPLICATE_DELEGATE_TICKETS')
  const existing = matches[0] ? await call(`/api/tasks/${encodeURIComponent(matches[0].id)}`) : null
  if (existing && !existing.description.includes(`Reference: ${reference}\n`)) throw new Error('DELEGATE_REFERENCE_MISMATCH')
  if (existing?.archivedAt) throw new Error('DELEGATE_TICKET_ARCHIVED')
  if (existing && input.expectedVersion !== existing.version) throw new Error('TASKS_VERSION_REQUIRED_OR_STALE')
  if (existing?.status === 'done' && input.state !== 'done' && input.reopen !== true) throw new Error('EXPLICIT_REOPEN_REQUIRED')
  if (input.state === 'done' && (!input.evidence || !input.verified)) throw new Error('DONE_REQUIRES_REVIEW_EVIDENCE')
  const payload = {
    title: `[${input.taskId}] ${input.title}`,
    description: `Reference: ${reference}\nPlan: .delegate/tasks/${input.job}/plan.md\nBrief: .delegate/tasks/${input.job}/${input.taskId}.brief.md\nReport: .delegate/tasks/${input.job}/${input.taskId}.report.md\n\n${input.description ?? ''}\n\nState: ${input.state}\n${input.state === 'blocked' ? `Blocker: ${input.blocker ?? 'See plan'}\n` : ''}${input.evidence ? `Evidence: ${input.evidence}\n` : ''}`,
    type: 'task', status: statuses[input.state], priority: input.priority ?? 'medium',
    labels: [...new Set([...(existing?.labels ?? []), 'delegation', label])],
  }
  const task = existing
    ? await call(`/api/tasks/${encodeURIComponent(existing.id)}`, 'PATCH', { ...payload, expectedVersion: input.expectedVersion })
    : await call('/api/tasks', 'POST', payload)
  const checked = await call(`/api/tasks/${encodeURIComponent(task.id)}`)
  if (checked.status !== payload.status || checked.description !== payload.description || checked.title !== payload.title) throw new Error('TASKS_READBACK_MISMATCH')
  return { action: existing ? 'updated' : 'created', reference, id: checked.id, ticketKey: checked.ticketKey, version: checked.version, url: `${base.origin}/tasks/${checked.ticketKey}` }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv[2] === '--help') {
      console.log('node tools/delegate-tasks.mjs < request.json | node tools/delegate-tasks.mjs --input request.json\nRequires DELEGATE_TASKS_COOKIE (existing authorized session); config: .delegate/tasks-tool.json. Never retry uncertain POST automatically.')
    } else {
      const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
      const config = JSON.parse(readFileSync(resolve(root, '.delegate/tasks-tool.json'), 'utf8'))
      if (!process.env.DELEGATE_TASKS_COOKIE) throw new Error('TASKS_SESSION_REQUIRED')
      const input = JSON.parse(readFileSync(process.argv[2] === '--input' ? process.argv[3] : 0, 'utf8'))
      console.log(JSON.stringify(await syncTask(input, { baseUrl: config.baseUrl, cookie: process.env.DELEGATE_TASKS_COOKIE })))
    }
  } catch (error) {
    const code = error instanceof Error && /^[A-Z][A-Z_0-9]+$/.test(error.message) ? error.message : 'TASKS_SYNC_FAILED'
    console.error(code)
    process.exitCode = 1
  }
}
