import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  readKnowledgeGraph: vi.fn(),
  hasKnowledgeGraph: vi.fn(),
}))
vi.mock("@/server/session", () => ({ getSessionUser: mocks.getSessionUser }))
vi.mock("@/server/knowledge-graph", () => ({
  readKnowledgeGraph: mocks.readKnowledgeGraph,
  hasKnowledgeGraph: mocks.hasKnowledgeGraph,
}))

import { GET, HEAD } from "./route"

describe("private knowledge graph & diagram HTML route", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.hasKnowledgeGraph.mockResolvedValue(true)
  })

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
    expect(mocks.readKnowledgeGraph).toHaveBeenCalledWith("graph")
  })

  test("maps valid view parameter to readKnowledgeGraph for diagram tabs", async () => {
    mocks.getSessionUser.mockResolvedValue({ role: "admin", banned: false })
    mocks.readKnowledgeGraph.mockResolvedValue("<!doctype html><div>Arch Diagram</div>")
    const req = new Request("http://localhost:3010/api/admin/knowledge-graph?view=arch-context")
    const response = await GET(req)
    expect(response.status).toBe(200)
    expect(mocks.readKnowledgeGraph).toHaveBeenCalledWith("arch-context")
  })

  test.each([
    "../secret",
    "../../etc/passwd",
    "non-existent-view",
    "invalid/path",
    "arch-context.html",
  ])("rejects invalid or path-traversal view ID %s with 404 without reading file", async (maliciousView) => {
    mocks.getSessionUser.mockResolvedValue({ role: "admin", banned: false })
    const req = new Request(`http://localhost:3010/api/admin/knowledge-graph?view=${encodeURIComponent(maliciousView)}`)
    const response = await GET(req)
    expect(response.status).toBe(404)
    expect(mocks.readKnowledgeGraph).not.toHaveBeenCalled()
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
    // Sync script present and contains event.source verification
    expect(darkText).toContain('id="parent-theme-sync"')
    expect(darkText).toContain("event.source !== window.parent")
  })

  test("a missing graph returns 404 without leaking a local path", async () => {
    mocks.getSessionUser.mockResolvedValue({ role: "admin", banned: false })
    mocks.readKnowledgeGraph.mockResolvedValue(null)
    const response = await GET()
    expect(response.status).toBe(404)
    expect(await response.text()).toBe("")
  })

  test("HEAD request checks admin and file existence without returning body", async () => {
    mocks.getSessionUser.mockResolvedValue({ role: "admin", banned: false })
    mocks.hasKnowledgeGraph.mockResolvedValue(true)

    const req = new Request("http://localhost:3010/api/admin/knowledge-graph?view=erd-studio")
    const res = await HEAD(req)
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toContain("text/html")
    expect(mocks.hasKnowledgeGraph).toHaveBeenCalledWith("erd-studio")

    mocks.hasKnowledgeGraph.mockResolvedValue(false)
    const missingRes = await HEAD(req)
    expect(missingRes.status).toBe(404)

    mocks.getSessionUser.mockResolvedValue(null)
    const unauthRes = await HEAD(req)
    expect(unauthRes.status).toBe(404)
  })
})
