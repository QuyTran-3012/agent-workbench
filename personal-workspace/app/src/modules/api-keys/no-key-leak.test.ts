import { describe, expect, it } from "vitest"
import { toApiProviderView } from "./api-keys-repo"
import { encryptSecret } from "./secret"

describe("API Keys Security - No Key Leak", () => {
  it("toApiProviderView never includes apiKeyEnc, raw key, or secret plaintext", () => {
    const rawSecret = "sk-super-secret-production-token-9999"
    const enc = encryptSecret(rawSecret)

    const dbRow = {
      id: "prov-123",
      userId: "user-abc",
      name: "DeepSeek chính",
      providerType: "deepseek",
      baseUrl: "https://api.deepseek.com/v1",
      defaultModel: "deepseek-chat",
      apiKeyEnc: enc,
      apiKeyLast4: "9999",
      status: "configured",
      errorMessage: null,
      description: "Ghi chú bảo mật",
      lastTestedAt: new Date("2026-11-13T10:00:00Z"),
      createdAt: new Date("2026-11-13T09:00:00Z"),
      updatedAt: new Date("2026-11-13T09:30:00Z"),
    }

    const view = toApiProviderView(dbRow)

    // Kiểm tra cấu trúc view
    expect(view).not.toHaveProperty("apiKeyEnc")
    expect(view).not.toHaveProperty("apiKey")
    expect(view).not.toHaveProperty("secret")

    // Kiểm tra toàn bộ giá trị trong object
    const serialized = JSON.stringify(view)
    expect(serialized).not.toContain(rawSecret)
    expect(serialized).not.toContain(enc)

    // Masked key chỉ chứa 4 ký tự cuối và dấu chấm che
    expect(view.maskedKey).toBe("••••••••••••9999")
    expect(view.hasKey).toBe(true)
  })

  it("handles missing key safely without throwing or leaking", () => {
    const dbRow = {
      id: "prov-456",
      userId: "user-abc",
      name: "Custom API",
      providerType: "custom",
      baseUrl: "https://api.example.com",
      defaultModel: null,
      apiKeyEnc: null,
      apiKeyLast4: null,
      status: "missing",
      errorMessage: null,
      description: null,
      lastTestedAt: null,
      createdAt: new Date("2026-11-13T09:00:00Z"),
      updatedAt: new Date("2026-11-13T09:30:00Z"),
    }

    const view = toApiProviderView(dbRow)
    expect(view.hasKey).toBe(false)
    expect(view.maskedKey).toBe("Chưa thiết lập")
    expect(view.status).toBe("missing")
  })
})
