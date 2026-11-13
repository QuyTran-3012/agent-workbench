import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { connectTasks, disconnectTasks, loadTasksCredentials } from './tasks-auth.mjs'

const statuses = { draft: 'backlog', pending: 'to_do', running: 'in_progress', review: 'in_review', done: 'done', blocked: 'backlog' }

// Transport is injectable so the same tool can use a signed-in browser fetch.
// No credentials are stored in plans, config, request files, or output.
export async function syncTask(input, { baseUrl, fetch: send = fetch, cookie } = {}) {
  const base = new URL(baseUrl)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || base.protocol !== 'http:') throw new Error('LOCAL_TASKS_URL_REQUIRED')
  if (!/^[a-z0-9][a-z0-9-]*$/.test(input.job ?? '') || !/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(input.taskId ?? '')) throw new Error('INVALID_DELEGATE_REFERENCE')
  if (input.action !== 'inspect' && !Object.hasOwn(statuses, input.state)) throw new Error('INVALID_DELEGATE_STATE')
  if (input.action !== 'inspect' && (typeof input.title !== 'string' || !input.title.trim())) throw new Error('TITLE_REQUIRED')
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
      const result = await call(`/api/tasks?label=${encodeURIComponent(label)}&archive=${archive}&page=${page}&pageSize=50`)
      matches.push(...result.items)
      totalPages = result.totalPages ?? 1
      page++
    } while (page <= totalPages)
  }
  if (matches.length > 1) throw new Error('DUPLICATE_DELEGATE_TICKETS')
  const existing = matches[0]
  if (input.action === 'inspect') return { action: 'inspected', task: existing ?? null }
  if (existing && existing.archivedAt) throw new Error('CANNOT_SYNC_ARCHIVED_TASK')
  if (existing && !existing.labels?.includes(label)) throw new Error('DELEGATE_REFERENCE_MISMATCH')
  if (existing && !existing.description?.includes(input.prompt ?? '')) throw new Error('TASK_REFERENCE_MISMATCH')
  if (input.state === 'done' && (!input.verified || !input.evidence?.trim())) throw new Error('DONE_REQUIRES_VERIFIED_EVIDENCE')
  if (existing && existing.status === 'done' && input.state !== 'done' && !input.reopen) throw new Error('EXPLICIT_REOPEN_REQUIRED')
  const title = `[${input.taskId}] ${input.title}`
  const combinedLabels = [...new Set([label, 'delegation', ...(input.labels ?? []), ...(existing?.labels ?? [])])]
  if (!existing) {
    const created = await call('/api/tasks', 'POST', {
      title,
      description: input.prompt ?? '',
      status: statuses[input.state],
      priority: input.priority ?? 'medium',
      labels: combinedLabels,
      ...(input.assignedAgent ? { assignedAgent: input.assignedAgent } : {}),
    })
    return { action: 'created', id: created.id, ticketKey: created.ticketKey, version: created.version }
  }
  if (input.expectedVersion === undefined) throw new Error('VERSION_REQUIRED_FOR_UPDATE')
  if (input.expectedVersion !== existing.version) throw new Error('VERSION_MISMATCH')
  let currentVersion = existing.version
  if (input.blocker?.trim()) {
    const comment = await call(`/api/tasks/${existing.id}/comments`, 'POST', { expectedVersion: currentVersion, body: `[delegate:blocker]\n${input.blocker.trim()}` })
    currentVersion = comment.version
  }
  if (input.evidence?.trim()) {
    const comment = await call(`/api/tasks/${existing.id}/comments`, 'POST', { expectedVersion: currentVersion, body: `[delegate:evidence]\n${input.evidence.trim()}` })
    currentVersion = comment.version
  }
  const patch = {
    expectedVersion: currentVersion,
    title,
    status: statuses[input.state],
    labels: combinedLabels,
    ...(input.priority ? { priority: input.priority } : {}),
    ...(input.assignedAgent !== undefined ? { assignedAgent: input.assignedAgent } : {}),
  }
  const updated = await call(`/api/tasks/${existing.id}`, 'PATCH', patch)
  return { action: 'updated', id: updated.id, ticketKey: updated.ticketKey, version: updated.version }
}

export async function runAgentTask(input, { baseUrl, cookie, fetch: send = fetch } = {}) {
  const base = new URL(baseUrl)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || base.protocol !== 'http:') throw new Error('LOCAL_TASKS_URL_REQUIRED')
  if (!/^[a-z][a-z0-9-]{0,63}$/.test(input.agent ?? '')) throw new Error('INVALID_AGENT_SLUG')
  async function call(path, method = 'GET', payload) {
    const response = await send(new URL(path, base.origin).href, {
      method, redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { Origin: base.origin, ...(cookie ? { Cookie: cookie } : {}), ...(payload ? { 'Content-Type': 'application/json' } : {}) },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    })
    if (!response.ok) throw new Error(`TASKS_HTTP_${response.status}`)
    const value = await response.json()
    if (!value.ok) throw new Error('TASKS_INVALID_RESPONSE')
    return value.data
  }
  if (input.action === 'list') {
    const result = await call(`/api/tasks?assignedAgent=${encodeURIComponent(input.agent)}&status=to_do&archive=active&page=1&pageSize=50`)
    return {
      items: result.items.map(t => ({ id: t.id, ticketKey: t.ticketKey, title: t.title, version: t.version, status: t.status })),
      totalPages: result.totalPages ?? 1,
    }
  }
  if (!/^[A-Z]+-\d+$/.test(input.ticketKey ?? '')) throw new Error('INVALID_TICKET_KEY')
  const task = await call(`/api/tasks/by-key/${encodeURIComponent(input.ticketKey)}`)
  if (!task) throw new Error('TASK_NOT_FOUND')
  if (input.action === 'get') {
    if (task.assignedAgent !== input.agent) throw new Error('ASSIGNED_TO_ANOTHER_AGENT')
    return { id: task.id, ticketKey: task.ticketKey, title: task.title, prompt: task.description, status: task.status, version: task.version, assignedAgent: task.assignedAgent }
  }
  if (input.action === 'start') {
    if (task.assignedAgent !== input.agent) throw new Error('ASSIGNED_TO_ANOTHER_AGENT')
    if (input.expectedVersion === undefined) throw new Error('VERSION_REQUIRED')
    if (task.status !== 'to_do') throw new Error('TASK_NOT_READY_TO_START')
    if (!task.description?.trim()) throw new Error('TASK_PROMPT_EMPTY')
    const claimed = await call(`/api/tasks/${task.id}/claim`, 'POST', { agent: input.agent, expectedVersion: input.expectedVersion })
    return { action: 'started', id: claimed.id, ticketKey: claimed.ticketKey, version: claimed.version }
  }
  if (input.action === 'report') {
    if (task.assignedAgent !== input.agent) throw new Error('ASSIGNED_TO_ANOTHER_AGENT')
    if (input.expectedVersion === undefined) throw new Error('VERSION_REQUIRED')
    if (!input.report?.trim()) throw new Error('REPORT_EMPTY')
    const comment = await call(`/api/tasks/${task.id}/comments`, 'POST', { expectedVersion: input.expectedVersion, body: `[${input.agent}]\n${input.report.trim()}` })
    const updated = await call(`/api/tasks/${task.id}`, 'PATCH', { expectedVersion: comment.version, status: 'in_review' })
    return { action: 'reported', id: updated.id, ticketKey: updated.ticketKey, version: updated.version, task: updated }
  }
  if (input.action === 'review') {
    if (task.status !== 'in_review') throw new Error('TASK_NOT_IN_REVIEW')
    const expectedVer = input.expectedVersion ?? task.version
    const claimedReview = await call(`/api/tasks/${task.id}/review`, 'POST', {
      action: 'claim',
      expectedVersion: expectedVer,
      agent: input.agent,
    })
    const prevExecutor = claimedReview.history?.items?.find(e => e.field === 'assignedAgent' && e.oldValue)?.oldValue ?? 'antigravity'
    return {
      action: 'review_claimed',
      id: claimedReview.id,
      ticketKey: claimedReview.ticketKey,
      version: claimedReview.version,
      task: claimedReview,
      prompt: claimedReview.description,
      comments: claimedReview.comments ?? [],
      history: claimedReview.history ?? [],
      executor: prevExecutor,
    }
  }
  if (input.action === 'approve' || input.action === 'review-approve') {
    if (task.status !== 'in_review') throw new Error('TASK_NOT_IN_REVIEW')
    if (input.expectedVersion === undefined) throw new Error('VERSION_REQUIRED')
    const approved = await call(`/api/tasks/${task.id}/review`, 'POST', {
      action: 'approve',
      expectedVersion: input.expectedVersion,
      agent: input.agent,
      evidence: input.evidence?.trim() || input.comment?.trim() || undefined,
    })
    return { action: 'approved', approved: true, id: approved.id, ticketKey: approved.ticketKey, version: approved.version, task: approved }
  }
  if (input.action === 'reject' || input.action === 'review-reject') {
    if (task.status !== 'in_review') throw new Error('TASK_NOT_IN_REVIEW')
    if (input.expectedVersion === undefined) throw new Error('VERSION_REQUIRED')
    if (!input.reason?.trim() && !input.comment?.trim()) throw new Error('REVIEW_REASON_REQUIRED')
    const rejected = await call(`/api/tasks/${task.id}/review`, 'POST', {
      action: 'reject',
      expectedVersion: input.expectedVersion,
      agent: input.agent,
      reason: input.reason?.trim() || input.comment?.trim(),
      reassignTo: input.reassignTo?.trim() || undefined,
    })
    return { action: 'rejected', rejected: true, returnedTo: rejected.assignedAgent, id: rejected.id, ticketKey: rejected.ticketKey, version: rejected.version, task: rejected }
  }
  throw new Error('UNKNOWN_AGENT_ACTION')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv[2] === '--help') {
      console.log('node tools/delegate-tasks.mjs connect planner|reviewer|antigravity|codex|claude\nstatus PROFILE | disconnect PROFILE\nget TASK-123 codex | list codex | start TASK-123 codex VERSION\nreview TASK-123 codex [VERSION] | approve TASK-123 codex VERSION EVIDENCE | reject TASK-123 codex VERSION REASON\nSync/report JSON: stdin or --input request.json\nUses saved Windows connection or DELEGATE_TASKS_COOKIE. Never retry uncertain POST automatically.')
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
        const response = await fetch(new URL('/api/tasks/identity', config.baseUrl), { redirect: 'error', signal: AbortSignal.timeout(30_000), headers: credentials.cookie ? { Cookie: credentials.cookie } : {} })
        if (!response.ok) throw new Error(`TASKS_HTTP_${response.status}`)
        const identity = await response.json()
        console.log(JSON.stringify({ connected: true, profile, ...identity.data })); process.exit(0)
      }
      let input
      if (action === "list") {
        input = { action, agent: process.argv[3] }
      } else if (["get", "start"].includes(action)) {
        input = {
          action,
          ticketKey: process.argv[3],
          agent: process.argv[4],
          expectedVersion: process.argv[5] !== undefined ? Number(process.argv[5]) : undefined,
        }
      } else if (action === "review") {
        input = {
          action,
          ticketKey: process.argv[3],
          agent: process.argv[4],
          expectedVersion: process.argv[5] !== undefined ? Number(process.argv[5]) : undefined,
        }
      } else if (["approve", "reject"].includes(action)) {
        input = {
          action,
          ticketKey: process.argv[3],
          agent: process.argv[4],
          expectedVersion: process.argv[5] !== undefined ? Number(process.argv[5]) : undefined,
          [action === "approve" ? "evidence" : "reason"]: process.argv[6] ?? "",
        }
      } else {
        input = JSON.parse(readFileSync(action === "--input" ? process.argv[3] : 0, "utf8"))
      }
      const profileToLoad = [
        "get",
        "list",
        "start",
        "report",
        "review",
        "approve",
        "reject",
        "review-approve",
        "review-reject",
      ].includes(input.action)
        ? (input.agent ?? input.profile)
        : (input.profile ?? (input.state === "done" ? "reviewer" : "planner"))
      let credentials
      try {
        credentials = loadTasksCredentials(profileToLoad, config.baseUrl)
      } catch (err) {
        if (profileToLoad !== 'planner') {
          // Fallback to planner profile if another profile is not explicitly connected
          try {
            credentials = loadTasksCredentials('planner', config.baseUrl)
          } catch {
            throw err
          }
        } else {
          throw err
        }
      }
      console.log(JSON.stringify(await ([
        "get",
        "list",
        "start",
        "report",
        "review",
        "approve",
        "reject",
        "review-approve",
        "review-reject",
      ].includes(input.action) ? runAgentTask : syncTask)(input, { baseUrl: config.baseUrl, ...credentials })))
    }
  } catch (error) {
    const code = error instanceof Error && /^[A-Z][A-Z_0-9]+$/.test(error.message) ? error.message : 'TASKS_SYNC_FAILED'
    console.error(code)
    const hints = {
      TASKS_CONNECTION_REQUIRED: 'Chưa kết nối Tasks hoặc phiên đã hết hạn. Hãy đăng nhập Tasks trên trình duyệt và connect profile (hoặc đặt biến DELEGATE_TASKS_COOKIE).',
      TASKS_TOKEN_REJECTED: 'Tasks từ chối phiên đăng nhập (HTTP 401/403). Kiểm tra tài khoản có quyền Tasks trên web rồi kết nối lại.',
      TASKS_SERVER_UNREACHABLE: 'Không kết nối được Tasks. Kiểm tra ứng dụng đang chạy và baseUrl trong .delegate/tasks-tool.json.',
      TASKS_SERVER_TIMEOUT: 'Tasks phản hồi quá lâu. Kiểm tra server và thử lại.',
      TASKS_HTTP_500: 'Server Tasks đang lỗi. Kiểm tra log ứng dụng.',
    }
    if (hints[code]) console.error(hints[code])
    process.exitCode = 1
  }
}
