import { afterEach, describe, expect, it, vi } from "vitest"

const { requireUser } = vi.hoisted(() => ({ requireUser: vi.fn() }))
vi.mock("@/server/session", () => ({ requireUser }))
import { runDeepSeekDemo } from "./ai-office-demo-action"

describe("AI Office DeepSeek demo", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

  it("rejects non-admin users without calling the provider", async () => {
    requireUser.mockResolvedValue({ role: "user" })
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    expect(await runDeepSeekDemo("test-key", "hello")).toEqual({ ok: false, error: "FORBIDDEN" })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("sends a bounded request to DeepSeek and returns its response", async () => {
    requireUser.mockResolvedValue({ role: "admin" })
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: "Demo result" } }] }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)
    expect(await runDeepSeekDemo("test-key", "hello")).toEqual({ ok: true, content: "Demo result" })
    const [url, options] = fetchMock.mock.calls[0]
    expect(url).toBe("https://modelapi.vn/v1/chat/completions")
    expect(JSON.parse(options.body)).toMatchObject({ model: "deepseek-v4.1-flash", max_tokens: 512 })
    expect(options.redirect).toBe("error")
  })

  it("does not return provider errors or credentials", async () => {
    requireUser.mockResolvedValue({ role: "admin" })
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("test-key")))
    expect(await runDeepSeekDemo("test-key", "hello")).toEqual({ ok: false, error: "NETWORK_ERROR" })
  })
})
