export type ProviderType =
  | "youtube"
  | "deepseek"
  | "openai_compatible"
  | "custom"

export type ProviderCategory = "service" | "ai" | "custom"

export interface ProviderCredentials {
  baseUrl: string
  apiKey: string
  model?: string | null
}

export interface TestConnectionResult {
  ok: boolean
  message: string
}

export interface ProviderDefinition {
  id: ProviderType
  label: string
  description: string
  category: ProviderCategory
  isAiProvider: boolean
  defaultBaseUrl: string
  isBaseUrlRequired: boolean
  isBaseUrlEditable?: boolean
  defaultModel?: string
  defaultModelPlaceholder?: string
  supportsTestConnection: boolean
}

export const PROVIDER_REGISTRY: Record<ProviderType, ProviderDefinition> = {
  youtube: {
    id: "youtube",
    label: "YouTube Data API",
    description:
      "Kết nối Google Cloud YouTube Data API v3 để truy vấn siêu dữ liệu video, kênh và danh sách phát.",
    category: "service",
    isAiProvider: false,
    defaultBaseUrl: "https://www.googleapis.com/youtube/v3",
    isBaseUrlRequired: true,
    isBaseUrlEditable: false,
    supportsTestConnection: true,
  },
  deepseek: {
    id: "deepseek",
    label: "DeepSeek",
    description:
      "Mô hình ngôn ngữ DeepSeek (V3, R1) phục vụ lập luận, phân tích và sinh nội dung.",
    category: "ai",
    isAiProvider: true,
    defaultBaseUrl: "https://api.deepseek.com/v1",
    isBaseUrlRequired: true,
    defaultModel: "deepseek-chat",
    defaultModelPlaceholder: "deepseek-chat, deepseek-reasoner",
    supportsTestConnection: true,
  },
  openai_compatible: {
    id: "openai_compatible",
    label: "OpenAI-compatible API",
    description:
      "Bất kỳ endpoint tương thích OpenAI nào (OpenAI, OpenRouter, Groq, Together, Ollama, vLLM).",
    category: "ai",
    isAiProvider: true,
    defaultBaseUrl: "https://api.openai.com/v1",
    isBaseUrlRequired: true,
    defaultModel: "gpt-4o",
    defaultModelPlaceholder: "gpt-4o, gpt-4o-mini, claude-3-5-sonnet...",
    supportsTestConnection: true,
  },
  custom: {
    id: "custom",
    label: "Custom API key",
    description:
      "Khóa API tùy chỉnh cho các dịch vụ bên ngoài, webhook hoặc hệ thống nội bộ.",
    category: "custom",
    isAiProvider: false,
    defaultBaseUrl: "",
    isBaseUrlRequired: true,
    supportsTestConnection: false,
  },
}

export const ALL_PROVIDER_TYPES: ProviderType[] = [
  "youtube",
  "deepseek",
  "openai_compatible",
  "custom",
]

export function getProviderDefinition(
  type: string
): ProviderDefinition | undefined {
  if (type in PROVIDER_REGISTRY) {
    return PROVIDER_REGISTRY[type as ProviderType]
  }
  return undefined
}

export function getAllProviderDefinitions(): ProviderDefinition[] {
  return ALL_PROVIDER_TYPES.map((type) => PROVIDER_REGISTRY[type])
}

export function isAiProvider(type: string): boolean {
  const def = getProviderDefinition(type)
  return def?.isAiProvider ?? false
}
