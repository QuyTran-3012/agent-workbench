import { beforeEach, describe, expect, it, vi } from "vitest"
import { discoverModels } from "./model-discovery"
import { safeOutboundFetch } from "./validation"

vi.mock("./validation", async (original) => ({
  ...await original<typeof import("./validation")>(),
  safeOutboundFetch: vi.fn(),
}))

beforeEach(() => vi.clearAllMocks())

describe("model discovery", () => {
  it.each([
    ["https://api.example.com", "https://api.example.com/v1/models"],
    ["https://api.example.com/v1/", "https://api.example.com/v1/models"],
    ["https://api.example.com/api/v1", "https://api.example.com/api/v1/models"],
    ["https://api.example.com/custom", "https://api.example.com/custom/models"],
  ])("fetches %s with bearer authentication", async (baseUrl, endpoint) => {
    vi.mocked(safeOutboundFetch).mockResolvedValue(Response.json({ data: [{ id: "b" }, { id: "a" }, { id: "a" }, {}, { id: "" }] }))
    expect(await discoverModels({ baseUrl, apiKey: "secret" })).toEqual({ ok: true, data: ["a", "b"] })
    expect(safeOutboundFetch).toHaveBeenCalledWith(endpoint, expect.objectContaining({
      headers: { Accept: "application/json", Authorization: "Bearer secret" },
      cache: "no-store",
    }))
  })

  it.each(["http://localhost/v1", "https://127.0.0.1", "https://api.example.com?key=secret"])('rejects unsafe base URL %s before fetching', async (baseUrl) => {
    expect((await discoverModels({ baseUrl, apiKey: "secret" })).ok).toBe(false)
    expect(safeOutboundFetch).not.toHaveBeenCalled()
  })

  it("rejects an unexpected payload", async () => {
    vi.mocked(safeOutboundFetch).mockResolvedValue(Response.json({ models: [] }))
    expect(await discoverModels({ baseUrl: "https://api.example.com/v1", apiKey: "secret" })).toMatchObject({ ok: false, code: "INVALID_RESPONSE" })
  })

  it("does not expose provider errors or secrets", async () => {
    vi.mocked(safeOutboundFetch).mockResolvedValue(new Response("secret", { status: 401 }))
    const credentials = { baseUrl: "https://api.example.com/v1", apiKey: "secret" }
    expect(JSON.stringify(await discoverModels(credentials))).not.toContain("secret")
    vi.mocked(safeOutboundFetch).mockRejectedValue(new Error("secret"))
    expect(JSON.stringify(await discoverModels(credentials))).not.toContain("secret")
  })
})
