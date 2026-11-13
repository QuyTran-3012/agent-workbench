import { test } from 'node:test'
import assert from 'node:assert/strict'
import { credentialPath, loadTasksCredentials, validateTasksIdentity } from './tasks-auth.mjs'

test('saved profile paths isolate repository origin and validate profile slugs', () => {
  const base = 'http://localhost:3010'
  assert.notEqual(credentialPath('planner', base), credentialPath('planner', 'http://localhost:3027'))
  assert.notEqual(credentialPath('planner', base), credentialPath('codex', base))
  assert.throws(() => credentialPath('../planner', base), /INVALID_AUTH_PROFILE/)
  assert.throws(() => credentialPath('planner', 'https://remote.example'), /LOCAL_TASKS_URL_REQUIRED/)
  assert.ok(credentialPath('planner', base).endsWith('planner.dpapi'))
})

test('environment cookie is loaded properly', () => {
  const credential = loadTasksCredentials('planner', 'http://localhost:3010', { DELEGATE_TASKS_COOKIE: 'test-cookie' })
  assert.deepEqual(credential, { cookie: 'better-auth.session_token=test-cookie' })

  const fullCookie = loadTasksCredentials('planner', 'http://localhost:3010', { DELEGATE_TASKS_COOKIE: 'better-auth.session_token=test-cookie' })
  assert.deepEqual(fullCookie, { cookie: 'better-auth.session_token=test-cookie' })
})

test('identity validation distinguishes rejected tokens, server errors and network failures', async () => {
  const base = 'http://localhost:3010'
  for (const status of [401, 403]) {
    await assert.rejects(validateTasksIdentity('fixture-cookie', 'planner', base, { fetch: async () => new Response(null, { status }) }), /TASKS_TOKEN_REJECTED/)
  }
  await assert.rejects(validateTasksIdentity('fixture-cookie', 'planner', base, { fetch: async () => new Response(null, { status: 500 }) }), /TASKS_HTTP_500/)
  await assert.rejects(validateTasksIdentity('fixture-cookie', 'planner', base, { fetch: async () => { throw new TypeError('fetch failed') } }), /TASKS_SERVER_UNREACHABLE/)
  await assert.rejects(validateTasksIdentity('fixture-cookie', 'planner', base, { fetch: async () => { const error = new Error(); error.name = 'TimeoutError'; throw error } }), /TASKS_SERVER_TIMEOUT/)
})

test('identity validation returns identity data on valid response', async () => {
  const send = async () => Response.json({ ok: true, data: { role: 'session', user: { id: 'u1', email: 'owner@test.com' } } })
  const identity = await validateTasksIdentity('fixture-cookie', 'planner', 'http://localhost:3010', { fetch: send })
  assert.deepEqual(identity, { role: 'session', user: { id: 'u1', email: 'owner@test.com' } })
})
