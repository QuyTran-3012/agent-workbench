import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  readKnowledgeGraph: vi.fn(),
}))
vi.mock("@/server/session", () => ({ getSessionUser: mocks.getSessionUser }))
vi.mock("@/server/knowledge-graph", () => ({
  readKnowledgeGraph: mocks.readKnowledgeGraph,
}))

import { GET } from "./route"

describe("private graph HTML", () => {
  beforeEach(() => vi.resetAllMocks())

  test.each([null, { role: "user" }, { role: "admin", banned: true }])(
    "denies unauthorized requests before reading the file (%j)",
    async (user) => {
      mocks.getSessionUser.mockResolvedValue(user)
      const response = await GET()
      expect(response.status).toBe(404)
      expect(mocks.readKnowledgeGraph).not.toHaveBeenCalled()
      expect(response.headers.get("Cache-Control")).toContain("no-store")
    }
  )

  test("admin receives HTML in a sandbox without app-origin privileges", async () => {
    mocks.getSessionUser.mockResolvedValue({ role: "admin", banned: false })
    mocks.readKnowledgeGraph.mockResolvedValue("<!doctype html><h1>Graph</h1>")
    const response = await GET()
    expect(response.status).toBe(200)
    expect(await response.text()).toContain("Graph")
    expect(response.headers.get("Content-Type")).toContain("text/html")
    expect(response.headers.get("Cache-Control")).toContain("no-store")
    expect(response.headers.get("Content-Security-Policy")).toContain(
      "sandbox allow-scripts allow-downloads"
    )
    expect(response.headers.get("Content-Security-Policy")).not.toContain(
      "allow-same-origin"
    )
  })

  test("preserves CSS [data-theme='light'] when injecting theme parameter into <html>", async () => {
    mocks.getSessionUser.mockResolvedValue({ role: "admin", banned: false })
    const sampleHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<style>
  :root { --bg: #0f0f1a; }
  [data-theme="light"] { --bg: #ffffff; }
</style>
<script id="graphify-theme-init">
(function () {
  var pref = null;
  try { pref = localStorage.getItem('graphify-theme'); } catch (e) {}
})();
</script>
</head>
<body>
<div id="graph"></div>
</body>
</html>`
    mocks.readKnowledgeGraph.mockResolvedValue(sampleHtml)

    const darkReq = new Request("http://localhost:3010/api/admin/knowledge-graph?theme=dark")
    const darkRes = await GET(darkReq)
    const darkText = await darkRes.text()

    // <html> must have data-theme="dark"
    expect(darkText).toContain('<html lang="en" data-theme="dark">')
    // CSS selector must NOT be corrupted to [data-theme="dark"]
    expect(darkText).toContain('[data-theme="light"]')
    expect(darkText).not.toContain('[data-theme="dark"]')
    // Injected theme param in init script
    expect(darkText).toContain("new URLSearchParams(window.location.search).get('theme')")
    // Sync script present
    expect(darkText).toContain('id="parent-theme-sync"')
  })

  test("a missing graph returns 404 without leaking a local path", async () => {
    mocks.getSessionUser.mockResolvedValue({ role: "admin", banned: false })
    mocks.readKnowledgeGraph.mockResolvedValue(null)
    const response = await GET()
    expect(response.status).toBe(404)
    expect(await response.text()).toBe("")
  })
})
