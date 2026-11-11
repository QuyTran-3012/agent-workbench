import { decryptSecret } from "@/modules/studio/secret"
import { prisma } from "@/server/db"

export type AiSettingsView = {
  baseUrl: string
  model: string
  keyLast4: string | null
  defaultLanguage: "vi" | "en"
  clipTimeoutSec: number
  museBrowserHidden: boolean
}

export const DEFAULT_AI_SETTINGS: AiSettingsView = {
  baseUrl: "https://api.shopaikey.com/v1",
  model: "gpt-5",
  keyLast4: null,
  defaultLanguage: "vi",
  clipTimeoutSec: 180,
  museBrowserHidden: true,
}

/**
 * Đọc cấu hình AI để hiển thị trên giao diện người dùng.
 * Tuyệt đối không trả về apiKeyEnc hoặc apiKey giải mã trong dữ liệu view này.
 */
export async function getAiSettingsView(
  userId: string
): Promise<AiSettingsView> {
  const row = await prisma.studioAiSettings.findUnique({
    where: { userId },
  })

  if (!row) {
    return { ...DEFAULT_AI_SETTINGS }
  }

  return {
    baseUrl: row.baseUrl,
    model: row.model,
    keyLast4: row.apiKeyLast4 ?? null,
    defaultLanguage: row.defaultLanguage === "en" ? "en" : "vi",
    clipTimeoutSec: row.clipTimeoutSec,
    museBrowserHidden: row.museBrowserHidden ?? true,
  }
}

/**
 * CHÚ Ý BẢO MẬT: Chỉ worker ở tiến trình riêng được gọi hàm này để lấy thông tin xác thực AI bao gồm API key đã giải mã.
 * Tuyệt đối KHÔNG import getAiCredentials hay decryptSecret trong src/app/** hoặc src/components/**!
 */
export async function getAiCredentials(
  userId: string
): Promise<{ baseUrl: string; model: string; apiKey: string } | null> {
  const row = await prisma.studioAiSettings.findUnique({
    where: { userId },
  })

  if (!row || !row.apiKeyEnc) {
    return null
  }

  const apiKey = decryptSecret(row.apiKeyEnc)
  return {
    baseUrl: row.baseUrl,
    model: row.model,
    apiKey,
  }
}
