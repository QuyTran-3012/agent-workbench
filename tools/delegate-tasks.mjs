import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { connectTasks, disconnectTasks, loadTasksCredentials } from './tasks-auth.mjs'

const statuses = { draft: 'backlog', pending: 'to_do', running: 'in_progress', review: 'in_review', done: 'done', blocked: 'backlog' }

// Transport is injectable so the same tool can use a signed-in browser fetch.
// No credentials are stored in plans, config, request files, or output.
export async function syncTask(input, { baseUrl, fetch: send = fetch, cookie, token } = {}) {
  const base = new URL(baseUrl)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || base.protocol !== 'http:') throw new Error('LOCAL_TASKS_URL_REQUIRED')
  if (!/^[a-z0-9][a-z0-9-]*$/.test(input.job ?? '') || !/^T[1-9]\d*$/.test(input.taskId ?? '')) throw new Error('INVALID_DELEGATE_REFERENCE')
  if (input.action !== 'inspect' && !Object.hasOwn(statuses, input.state)) throw new Error('INVALID_DELEGATE_STATE')
  if (input.action !== 'inspect' && (typeof input.title !== 'string' || !input.title.trim())) throw new Error('TITLE_REQUIRED')
  const reference = `delegate:${input.job}:${input.taskId}`
  const label = `delegate-${createHash('sha256').update(reference).digest('hex').slice(0, 24)}`
  async function call(path, method = 'GET', payload) {
    const response = await send(new URL(path, base.origin).href, {
      method, redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { Origin: base.origin, ...(payload ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : cookie ? { Cookie: cookie } : {}) },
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
      const value = await call(`/api/tasks?label=${label}&archive=${archive}&page=${page}&pageSize=50`)
      matches.push(...value.items)
      totalPages = value.totalPages
      if (!Number.isInteger(totalPages) || totalPages > 1000) throw new Error('TASKS_INVALID_PAGINATION')
      page++
    } while (page <= totalPages)
  }
  if (matches.length > 1) throw new Error('DUPLICATE_DELEGATE_TICKETS')
  const existing = matches[0] ? await call(`/api/tasks/${encodeURIComponent(matches[0].id)}`) : null
  if (existing && !existing.labels?.includes(label)) throw new Error('DELEGATE_REFERENCE_MISMATCH')
  if (input.action === 'inspect') return { reference, task: existing }
  if (existing?.archivedAt) throw new Error('DELEGATE_TICKET_ARCHIVED')
  if (existing && input.expectedVersion !== existing.version) throw new Error('TASKS_VERSION_REQUIRED_OR_STALE')
  if (existing?.status === 'done' && input.state !== 'done' && input.reopen !== true) throw new Error('EXPLICIT_REOPEN_REQUIRED')
  if (input.state === 'done' && (typeof input.evidence !== 'string' || !input.evidence.trim() || input.verified !== true)) throw new Error('DONE_REQUIRES_REVIEW_EVIDENCE')
  const payload = {
    title: `[${input.taskId}] ${input.title}`,
    description: input.prompt ?? input.description ?? existing?.description ?? "",
    assignedAgent: Object.hasOwn(input, "assignedAgent") ? input.assignedAgent : existing ? existing.assignedAgent : "antigravity",
    type: 'task', status: statuses[input.state], priority: input.priority ?? 'medium',
    labels: [...new Set([...(existing?.labels ?? []), 'delegation', label])],
  }
  if (!payload.description.trim()) throw new Error("EXECUTION_PROMPT_REQUIRED")
  const task = existing
    ? await call(`/api/tasks/${encodeURIComponent(existing.id)}`, 'PATCH', { ...payload, expectedVersion: input.expectedVersion })
    : await call('/api/tasks', 'POST', payload)
  let checked = await call(`/api/tasks/${encodeURIComponent(task.id)}`)
  if (checked.status !== payload.status || checked.description !== payload.description || checked.title !== payload.title) throw new Error('TASKS_READBACK_MISMATCH')
  const note = input.state === 'blocked' && input.blocker ? `Blocker: ${input.blocker}` : input.evidence ? `Review evidence: ${input.evidence}` : null
  if (note) {
    const commentBody = `[delegate-sync ${reference}]\n${note}`
    if (!checked.comments?.some(comment => comment.body === commentBody)) {
      await call(`/api/tasks/${encodeURIComponent(task.id)}/comments`, 'POST', { body: commentBody, expectedVersion: checked.version })
      checked = await call(`/api/tasks/${encodeURIComponent(task.id)}`)
    }
  }
  return { action: existing ? 'updated' : 'created', reference, id: checked.id, ticketKey: checked.ticketKey, version: checked.version, url: `${base.origin}/tasks/${checked.ticketKey}` }
}

export async function runAgentTask(input, { baseUrl, cookie, token, fetch: send = fetch } = {}) {
  const base = new URL(baseUrl)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || base.protocol !== 'http:') throw new Error('LOCAL_TASKS_URL_REQUIRED')
  const agent = input.agent?.trim().toLowerCase()
  if (!agent || !/^[a-z][a-z0-9-]{0,63}$/.test(agent)) throw new Error('AGENT_REQUIRED')
  async function call(path, method = 'GET', payload) {
    const response = await send(`${base.origin}${path}`, {
      method, redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { Origin: base.origin, ...(token ? { Authorization: `Bearer ${token}` } : cookie ? { Cookie: cookie } : {}), ...(payload ? { 'Content-Type': 'application/json' } : {}) },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    })
    if (!response.ok) throw new Error(`TASKS_HTTP_${response.status}`)
    const result = await response.json()
    if (!result.ok) throw new Error('TASKS_INVALID_RESPONSE')
    return result.data
  }
  if (input.action === 'list') {
    const result = await call(`/api/tasks?assignedAgent=${encodeURIComponent(agent)}&status=to_do&archive=active&page=1&pageSize=50`)
    return { ...result, instruction: 'Select an explicit ticket key. Do not start multiple tasks or choose silently.' }
  }
  const key = input.ticketKey?.trim().toUpperCase()
  if (!/^TASK-\d{3,}$/.test(key ?? '')) throw new Error('TICKET_KEY_REQUIRED')
  const task = await call(`/api/tasks/by-key/${key}`)
  if (task.assignedAgent !== agent) throw new Error('ASSIGNED_TO_ANOTHER_AGENT')
  if (input.action === 'get') return { task, prompt: task.description, instruction: 'Read repository rules and the prompt. Start only a ready to_do task after claiming its current version. Submit work for review; do not mark Done yourself.' }
  if (task.archivedAt) throw new Error('TASK_ARCHIVED')
  if (task.version !== input.expectedVersion) throw new Error('TASKS_VERSION_REQUIRED_OR_STALE')
  if (input.action === 'start') {
    const claimed = await call(`/api/tasks/${encodeURIComponent(task.id)}/claim`, 'POST', { agent, expectedVersion: input.expectedVersion })
    return { task: claimed, prompt: claimed.description }
  }
  if (input.action === 'report') {
    if (task.status !== 'in_progress' || typeof input.report !== 'string' || !input.report.trim()) throw new Error('RUNNING_TASK_AND_REPORT_REQUIRED')
    const comment = await call(`/api/tasks/${encodeURIComponent(task.id)}/comments`, 'POST', { body: `[${agent}]\n${input.report}`, expectedVersion: input.expectedVersion })
    // A failure after the comment is saved must be reconciled, never blindly retried.
    const updated = await call(`/api/tasks/${encodeURIComponent(task.id)}`, 'PATCH', { status: 'in_review', expectedVersion: comment.version })
    return { task: updated, reportSaved: true }
  }
  throw new Error('UNKNOWN_AGENT_ACTION')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv[2] === '--help') {
      console.log('node tools/delegate-tasks.mjs connect planner|antigravity|codex|claude\nstatus PROFILE | disconnect PROFILE\nget TASK-123 codex | list codex | start TASK-123 codex VERSION\nSync/report JSON: stdin or --input request.json\nUses saved Windows connection or DELEGATE_TASKS_TOKEN; legacy DELEGATE_TASKS_COOKIE supported. Never retry uncertain POST automatically.')
    } else {
      const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
      const config = JSON.parse(readFileSync(resolve(root, '.delegate/tasks-tool.json'), 'utf8'))
      const action = process.argv[2]
      if (action === 'connect') {
        const profile = process.argv[3] ?? 'planner'
        const fromStdin = process.argv.includes('--stdin')
        console.log(JSON.stringify(await connectTasks(profile, config.baseUrl, { fromStdin, ...(fromStdin ? { input: readFileSync(0, 'utf8') } : {}) })))
        process.exit(0)
      }
      if (action === 'disconnect') { console.log(JSON.stringify(disconnectTasks(process.argv[3] ?? 'planner', config.baseUrl))); process.exit(0) }
      if (action === 'status') {
        const profile = process.argv[3] ?? 'planner'
        const credentials = loadTasksCredentials(profile, config.baseUrl)
        const response = await fetch(new URL('/api/tasks/identity', config.baseUrl), { redirect: 'error', signal: AbortSignal.timeout(30_000), headers: credentials.token ? { Authorization: `Bearer ${credentials.token}` } : { Cookie: credentials.cookie } })
        if (!response.ok) throw new Error(`TASKS_HTTP_${response.status}`)
        const identity = await response.json()
        console.log(JSON.stringify({ connected: true, profile, ...identity.data })); process.exit(0)
      }
      const input = action === "list" ? { action, agent: process.argv[3] } : ["get", "start"].includes(action) ? { action, ticketKey: process.argv[3], agent: process.argv[4], expectedVersion: Number(process.argv[5]) } : JSON.parse(readFileSync(action === '--input' ? process.argv[3] : 0, 'utf8'))
      const credentials = loadTasksCredentials(["get", "list", "start", "report"].includes(input.action) ? input.agent : "planner", config.baseUrl)
      console.log(JSON.stringify(await (["get", "list", "start", "report"].includes(input.action) ? runAgentTask : syncTask)(input, { baseUrl: config.baseUrl, ...credentials })))
    }
  } catch (error) {
    const code = error instanceof Error && /^[A-Z][A-Z_0-9]+$/.test(error.message) ? error.message : 'TASKS_SYNC_FAILED'
    console.error(code)
    const hints = {
      TASKS_TOKEN_REJECTED: 'Tasks tu choi token (HTTP 401/403). Tao token moi trong Cai dat, kiem tra tai khoan co quyen Tasks, roi connect lai.',
      TASKS_SERVER_UNREACHABLE: 'Khong ket noi duoc Tasks. Kiem tra ung dung dang chay va baseUrl trong .delegate/tasks-tool.json.',
      TASKS_SERVER_TIMEOUT: 'Tasks phan hoi qua lau. Kiem tra server va thu lai.',
      TASKS_PLANNER_TOKEN_REQUIRED: 'Profile planner can token quyen Lap plan va review.',
      TASKS_AGENT_TOKEN_MISMATCH: 'Token can quyen Thuc thi task va dung agent trung voi ten profile.',
      TASKS_HTTP_500: 'Server Tasks dang loi. Kiem tra trang API token va log ung dung; khong can doi token chi vi loi server.',
    }
    if (hints[code]) console.error(hints[code])
    process.exitCode = 1
  }
}
