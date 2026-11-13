import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { AiProviderModelPicker } from "./ai-provider-model-picker"
import type { ApiProviderView } from "@/modules/api-keys/types"

const mockProviders: ApiProviderView[] = [
  {
    id: "prov-yt",
    name: "YouTube Data API",
    providerType: "youtube",
    providerLabel: "YouTube Data API",
    category: "service",
    isAiProvider: false,
    baseUrl: "https://www.googleapis.com/youtube/v3",
    defaultModel: null,
    models: [],
    status: "configured",
    isDefaultAi: false,
    isUsedByScriptwriter: false,
    errorMessage: null,
    description: "YouTube Provider",
    maskedKey: "AIza••••1234",
    hasKey: true,
    supportsTestConnection: true,
    lastTestedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "prov-ds",
    name: "DeepSeek Official",
    providerType: "deepseek",
    providerLabel: "DeepSeek",
    category: "ai",
    isAiProvider: true,
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    models: [
      {
        id: "mod-1",
        providerId: "prov-ds",
        name: "DeepSeek Chat",
        modelKey: "deepseek-chat",
        isEnabled: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "mod-2",
        providerId: "prov-ds",
        name: "DeepSeek Reasoner",
        modelKey: "deepseek-reasoner",
        isEnabled: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    status: "configured",
    isDefaultAi: true,
    isUsedByScriptwriter: true,
    errorMessage: null,
    description: "Primary DeepSeek API",
    maskedKey: "sk-••••9988",
    hasKey: true,
    supportsTestConnection: true,
    lastTestedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "prov-empty",
    name: "Empty AI Provider",
    providerType: "openai_compatible",
    providerLabel: "OpenAI-compatible API",
    category: "ai",
    isAiProvider: true,
    baseUrl: "https://api.openai.com/v1",
    defaultModel: null,
    models: [],
    status: "configured",
    isDefaultAi: false,
    isUsedByScriptwriter: false,
    errorMessage: null,
    description: null,
    maskedKey: "sk-••••5555",
    hasKey: true,
    supportsTestConnection: true,
    lastTestedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "prov-no-key",
    name: "Unkeyed AI Provider",
    providerType: "deepseek",
    providerLabel: "DeepSeek",
    category: "ai",
    isAiProvider: true,
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: null,
    models: [
      {
        id: "mod-unkey",
        providerId: "prov-no-key",
        name: "Chat Model",
        modelKey: "chat-v1",
        isEnabled: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    status: "missing",
    isDefaultAi: false,
    isUsedByScriptwriter: false,
    errorMessage: null,
    description: null,
    maskedKey: null,
    hasKey: false,
    supportsTestConnection: true,
    lastTestedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
]

describe("AiProviderModelPicker component", () => {
  it("renders only AI providers and filters out non-AI providers like YouTube", () => {
    const html = renderToString(
      <AiProviderModelPicker
        value={{ providerId: null, modelId: null }}
        onChange={() => {}}
        providers={mockProviders}
        locale="vi"
      />
    )

    // DeepSeek & Empty AI provider should be listed
    expect(html).toContain("DeepSeek Official")
    expect(html).toContain("Empty AI Provider")
    expect(html).toContain("Unkeyed AI Provider")

    // Non-AI provider should NOT be in the select options
    expect(html).not.toContain("YouTube Data API")
  })

  it("renders models for the selected provider", () => {
    const html = renderToString(
      <AiProviderModelPicker
        value={{ providerId: "prov-ds", modelId: "mod-1" }}
        onChange={() => {}}
        providers={mockProviders}
        locale="vi"
      />
    )

    expect(html).toContain("DeepSeek Chat")
    expect(html).toContain("deepseek-chat")
    expect(html).toContain("DeepSeek Reasoner")
    expect(html).toContain("deepseek-reasoner")
  })

  it("renders warning when selected provider has no models", () => {
    const html = renderToString(
      <AiProviderModelPicker
        value={{ providerId: "prov-empty", modelId: null }}
        onChange={() => {}}
        providers={mockProviders}
        locale="vi"
      />
    )

    expect(html).toContain("chưa có mô hình nào")
    expect(html).toContain("/settings/api-keys")
  })

  it("renders warning when selected provider is missing API key", () => {
    const html = renderToString(
      <AiProviderModelPicker
        value={{ providerId: "prov-no-key", modelId: "mod-unkey" }}
        onChange={() => {}}
        providers={mockProviders}
        locale="vi"
      />
    )

    expect(html).toContain("chưa được cấu hình API key")
  })

  it("supports English locale", () => {
    const html = renderToString(
      <AiProviderModelPicker
        value={{ providerId: null, modelId: null }}
        onChange={() => {}}
        providers={mockProviders}
        locale="en"
      />
    )

    expect(html).toContain("AI Provider")
    expect(html).toContain("-- Select AI Provider --")
  })
})
