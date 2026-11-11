import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, readdirSync, existsSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { connectTasks, credentialPath, loadTasksCredentials } from './tasks-auth.mjs'

test('Windows connection uses Node HTTP, encrypts tokens and preserves a valid profile on failure', { skip: process.platform !== 'win32' }, async () => {
  const token = 'pwt_' + 'x'.repeat(43)
  let reject = false
  const server = createServer((request, response) => {
    if (reject || request.headers.authorization !== `Bearer ${token}`) { response.writeHead(403); response.end(); return }
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({ ok: true, data: { role: 'planner', agent: null } }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const baseUrl = `http://127.0.0.1:${server.address().port}`
  const directory = mkdtempSync(join(tmpdir(), 'tasks-connection-test-'))
  const env = { DELEGATE_TASKS_AUTH_DIR: directory }
  const path = credentialPath('planner', baseUrl, env)
  try {
    const connected = await connectTasks('planner', baseUrl, { fromStdin: true, input: token, env })
    assert.equal(connected.connected, true)
    assert.equal(readFileSync(path, 'utf8').includes(token), false)
    assert.equal(loadTasksCredentials('planner', baseUrl, env).token, token)
    const encrypted = readFileSync(path, 'utf8')
    reject = true
    await assert.rejects(connectTasks('planner', baseUrl, { fromStdin: true, input: token, env }), /TASKS_TOKEN_REJECTED/)
    assert.equal(readFileSync(path, 'utf8'), encrypted)
    assert.deepEqual(readdirSync(dirname(path)), ['planner.dpapi'])
  } finally {
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
    if (existsSync(path)) unlinkSync(path)
    if (existsSync(dirname(path))) rmdirSync(dirname(path))
    rmdirSync(directory)
  }
})
