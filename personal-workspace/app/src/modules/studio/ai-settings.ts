import {
  getSelectedScriptwriterAi,
  getSelectedScriptwriterAiCredentials,
} from "@/modules/api-keys/api-keys-repo"
import { prisma } from "@/server/db"

export type ActiveAiProviderSummary = {
  id: string
  name: string
  providerType: string
  baseUrl: string
  model: string | null
  status: string
}

export type ActiveAiModelSummary = {
  id: string
  name: string
  modelKey: string
  isEnabled: boolean
}

export type AiSettingsView = {
  baseUrl: string
  model: string
  keyLast4: string | null
  hasApiKey: boolean
  defaultLanguage: "vi" | "en"
  clipTimeoutSec: number
  museBrowserHidden: boolean
  selectedProviderId: string | null
  selectedModelId: string | null
  imageProviderId: string | null
  imageModelId: string | null
  activeProvider: ActiveAiProviderSummary | null
  activeModel: ActiveAiModelSummary | null
}

export const DEFAULT_AI_SETTINGS: AiSettingsView = {
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-5",
  keyLast4: null,
  hasApiKey: false,
  defaultLanguage: "vi",
  clipTimeoutSec: 180,
  museBrowserHidden: true,
  selectedProviderId: null,
  selectedModelId: null,
  imageProviderId: null,
  imageModelId: null,
  activeProvider: null,
  activeModel: null,
}

/**
 * Đọc cấu hình AI và thông tin provider + model đã chọn để hiển thị trên giao diện YouTube Studio.
 * Tuyệt đối không trả về apiKeyEnc hoặc apiKey giải mã trong dữ liệu view này.
 */
export async function getAiSettingsView(
  userId: string
): Promise<AiSettingsView> {
  const [row, selection] = await Promise.all([
    prisma.studioAiSettings.findUnique({
      where: { userId },
    }),
    getSelectedScriptwriterAi(userId),
  ])

  const defaultLanguage = row?.defaultLanguage === "en" ? "en" : "vi"
  const clipTimeoutSec = row?.clipTimeoutSec ?? 180
  const museBrowserHidden = row?.museBrowserHidden ?? true

  const activeProvider = selection?.provider ?? null
  const activeModel = selection?.selectedModel ?? null

  const activeProviderSummary: ActiveAiProviderSummary | null = activeProvider
    ? {
        id: activeProvider.id,
        name: activeProvider.name,
        providerType: activeProvider.providerType,
        baseUrl: activeProvider.baseUrl,
        model: activeModel?.modelKey ?? activeProvider.defaultModel ?? null,
        status: activeProvider.status,
      }
    : null

  const activeModelSummary: ActiveAiModelSummary | null = activeModel
    ? {
        id: activeModel.id,
        name: activeModel.name,
        modelKey: activeModel.modelKey,
        isEnabled: activeModel.isEnabled,
      }
    : null

  return {
    baseUrl: activeProvider?.baseUrl ?? row?.baseUrl ?? "https://api.openai.com/v1",
    model: activeModel?.modelKey ?? activeProvider?.defaultModel ?? row?.model ?? "gpt-5",
    keyLast4: null,
    hasApiKey: activeProvider?.hasKey ?? false,
    defaultLanguage,
    clipTimeoutSec,
    museBrowserHidden,
    selectedProviderId: row?.selectedProviderId ?? activeProvider?.id ?? null,
    selectedModelId: row?.selectedModelId ?? activeModel?.id ?? null,
    imageProviderId: row?.imageProviderId ?? null,
    imageModelId: row?.imageModelId ?? null,
    activeProvider: activeProviderSummary,
    activeModel: activeModelSummary,
  }
}

/**
 * CHÚ Ý BẢO MẬT: Chỉ worker ở tiến trình riêng được gọi hàm này để lấy thông tin xác thực AI bao gồm API key đã giải mã.
 * Đọc từ API Provider & Model đã chọn cụ thể trong YouTube Settings / API Keys.
 * Tuyệt đối KHÔNG import getAiCredentials hay decryptSecret trong src/app/** hoặc src/components/**!
 */
export async function getAiCredentials(
  userId: string
): Promise<{ baseUrl: string; model: string; apiKey: string } | null> {
  const creds = await getSelectedScriptwriterAiCredentials(userId)
  if (!creds) {
    return null
  }

  return {
    baseUrl: creds.baseUrl,
    model: creds.model,
    apiKey: creds.apiKey,
  }
}
