import { describe, expect, it, vi } from "vitest"
import {
  ALL_PROVIDER_TYPES,
  getProviderDefinition,
  isAiProvider,
  PROVIDER_REGISTRY,
} from "./registry"
import { testProviderConnection, testYouTubeConnection } from "./testing"

describe("Provider Registry", () => {
  it("contains all 4 required provider types", () => {
    expect(ALL_PROVIDER_TYPES).toEqual([
      "youtube",
      "deepseek",
      "openai_compatible",
      "custom",
    ])

    for (const type of ALL_PROVIDER_TYPES) {
      const def = PROVIDER_REGISTRY[type]
      expect(def).toBeDefined()
      expect(def.id).toBe(type)
      expect(def.label).toBeTruthy()
      expect(def.description).toBeTruthy()
      expect(def.isBaseUrlRequired).toBe(true)
    }
  })

  it("correctly identifies AI and non-AI providers", () => {
    expect(isAiProvider("deepseek")).toBe(true)
    expect(isAiProvider("openai_compatible")).toBe(true)
    expect(isAiProvider("youtube")).toBe(false)
    expect(isAiProvider("custom")).toBe(false)
    expect(isAiProvider("unknown")).toBe(false)
  })

  it("has correct presets for YouTube and DeepSeek", () => {
    const yt = getProviderDefinition("youtube")
    expect(yt?.defaultBaseUrl).toBe("https://www.googleapis.com/youtube/v3")
    expect(yt?.supportsTestConnection).toBe(true)
    expect(yt?.isAiProvider).toBe(false)

    const ds = getProviderDefinition("deepseek")
    expect(ds?.defaultBaseUrl).toBe("https://api.deepseek.com/v1")
    expect(ds?.defaultModel).toBe("deepseek-chat")
    expect(ds?.supportsTestConnection).toBe(true)
    expect(ds?.isAiProvider).toBe(true)

    const custom = getProviderDefinition("custom")
    expect(custom?.supportsTestConnection).toBe(false)

    const openai = getProviderDefinition("openai_compatible")
    expect(openai?.supportsTestConnection).toBe(true)
  })

  it("YouTube testConnection succeeds on 200 OK", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ items: [] }),
    })
    vi.stubGlobal("fetch", mockFetch)

    const result = await testYouTubeConnection({
      baseUrl: "https://www.googleapis.com/youtube/v3",
      apiKey: "AIzaSyFakeKey12345",
    })

    expect(result.ok).toBe(true)
    expect(result.message).toContain("Kết nối thành công")

    const viaDispatch = await testProviderConnection("youtube", {
      baseUrl: "https://www.googleapis.com/youtube/v3",
      apiKey: "AIzaSyFakeKey12345",
    })
    expect(viaDispatch.ok).toBe(true)

    vi.unstubAllGlobals()
  })

  it("YouTube testConnection handles 400 invalid key", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        error: { message: "API key not valid. Please pass a valid API key." },
      }),
    })
    vi.stubGlobal("fetch", mockFetch)

    const result = await testYouTubeConnection({
      baseUrl: "https://www.googleapis.com/youtube/v3",
      apiKey: "invalid_key",
    })

    expect(result.ok).toBe(false)
    expect(result.message).toContain("API key not valid")

    vi.unstubAllGlobals()
  })

  it("YouTube testConnection handles 403 quota or disabled API", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({
        error: { message: "YouTube Data API v3 has not been used in project..." },
      }),
    })
    vi.stubGlobal("fetch", mockFetch)

    const result = await testYouTubeConnection({
      baseUrl: "https://www.googleapis.com/youtube/v3",
      apiKey: "key_with_api_disabled",
    })

    expect(result.ok).toBe(false)
    expect(result.message).toContain("YouTube Data API v3 has not been used")

    vi.unstubAllGlobals()
  })

  it("YouTube testConnection handles network errors gracefully", async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error("Network offline"))
    vi.stubGlobal("fetch", mockFetch)

    const result = await testYouTubeConnection({
      baseUrl: "https://www.googleapis.com/youtube/v3",
      apiKey: "any_key",
    })

    expect(result.ok).toBe(false)
    expect(result.message).toContain("Network offline")

    vi.unstubAllGlobals()
  })
})
