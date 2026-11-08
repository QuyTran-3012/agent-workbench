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

  test("a missing graph returns 404 without leaking a local path", async () => {
    mocks.getSessionUser.mockResolvedValue({ role: "admin", banned: false })
    mocks.readKnowledgeGraph.mockResolvedValue(null)
    const response = await GET()
    expect(response.status).toBe(404)
    expect(await response.text()).toBe("")
  })
})
