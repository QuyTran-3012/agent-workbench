import { createHash, randomUUID } from 'node:crypto'
import { existsSync, renameSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const script = fileURLToPath(new URL('./tasks-credentials.ps1', import.meta.url))

export function credentialPath(profile, baseUrl, env = process.env) {
  if (!/^[a-z][a-z0-9-]{0,63}$/.test(profile ?? '')) throw new Error('INVALID_AUTH_PROFILE')
  const base = new URL(baseUrl)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || base.protocol !== 'http:') throw new Error('LOCAL_TASKS_URL_REQUIRED')
  const key = createHash('sha256').update(`${root}\n${base.origin}`).digest('hex').slice(0, 20)
  return resolve(env.DELEGATE_TASKS_AUTH_DIR ?? resolve(root, '../claude-storage-local/delegate-tasks-auth'), key, `${profile}.dpapi`)
}

function powershell(args, options = {}) {
  if (process.platform !== 'win32') throw new Error('USE_DELEGATE_TASKS_TOKEN_ENV_ON_THIS_OS')
  const executable = resolve(process.env.SystemRoot ?? 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe')
  return spawnSync(executable, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args], { windowsHide: true, ...options })
}

export function loadTasksCredentials(profile, baseUrl, env = process.env) {
  if (env.DELEGATE_TASKS_TOKEN) return { token: env.DELEGATE_TASKS_TOKEN }
  const path = credentialPath(profile, baseUrl, env)
  if (existsSync(path)) {
    return { token: readEncryptedToken(path) }
  }
  if (env.DELEGATE_TASKS_COOKIE) return { cookie: env.DELEGATE_TASKS_COOKIE }
  throw new Error('TASKS_CONNECTION_REQUIRED')
}

function readEncryptedToken(path) {
  const result = powershell(['-Action', 'Read', '-Path', path], { encoding: 'utf8', maxBuffer: 4096 })
  if (result.status !== 0 || !/^pwt_[A-Za-z0-9_-]{43}$/.test(result.stdout ?? '')) throw new Error('TASKS_CREDENTIAL_READ_FAILED')
  return result.stdout
}

export async function validateTasksIdentity(token, profile, baseUrl, { fetch: send = fetch } = {}) {
  credentialPath(profile, baseUrl)
  let response
  try {
    response = await send(new URL('/api/tasks/identity', baseUrl), { redirect: 'error', signal: AbortSignal.timeout(15_000), headers: { Authorization: `Bearer ${token}` } })
  } catch (error) {
    throw new Error(error?.name === 'TimeoutError' ? 'TASKS_SERVER_TIMEOUT' : 'TASKS_SERVER_UNREACHABLE')
  }
  if (response.status === 401 || response.status === 403) throw new Error('TASKS_TOKEN_REJECTED')
  if (!response.ok) throw new Error(`TASKS_HTTP_${response.status}`)
  let identity
  try { identity = await response.json() } catch { throw new Error('TASKS_INVALID_RESPONSE') }
  if (!identity.ok || !identity.data) throw new Error('TASKS_INVALID_RESPONSE')
  if (profile === 'planner') {
    if (identity.data.role !== 'planner') throw new Error('TASKS_PLANNER_TOKEN_REQUIRED')
  } else if (identity.data.role !== 'executor' || identity.data.agent !== profile) throw new Error('TASKS_AGENT_TOKEN_MISMATCH')
  return identity.data
}

export async function connectTasks(profile, baseUrl, { fromStdin = false, input, env = process.env } = {}) {
  const path = credentialPath(profile, baseUrl, env)
  const pendingPath = `${path}.${randomUUID()}.pending`
  try {
    const result = powershell(['-Action', 'Connect', '-Path', pendingPath, '-BaseUrl', baseUrl, '-AuthProfile', profile, ...(fromStdin ? ['-FromStdin'] : [])], { ...(fromStdin ? { input, encoding: 'utf8' } : { stdio: 'inherit' }) })
    if (result.status !== 0) throw new Error('TASKS_CREDENTIAL_SAVE_FAILED')
    const identity = await validateTasksIdentity(readEncryptedToken(pendingPath), profile, baseUrl)
    // Preserve the previous working credential if validation fails.
    renameSync(pendingPath, path)
    return { connected: true, profile, role: identity.role, agent: identity.agent }
  } finally {
    if (existsSync(pendingPath)) unlinkSync(pendingPath)
  }
}

export function disconnectTasks(profile, baseUrl) {
  const path = credentialPath(profile, baseUrl)
  if (existsSync(path)) unlinkSync(path)
  return { disconnected: true, profile, note: 'Local connection removed. Revoke the token in Settings to invalidate other copies.' }
}
