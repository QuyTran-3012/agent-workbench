import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  getEnabledModules: vi.fn(),
  redirect: vi.fn(),
  notFound: vi.fn(),
  revalidatePath: vi.fn(),
  upsertAiSettings: vi.fn(),
  findUniqueAiSettings: vi.fn(),
}))

vi.mock("@/server/session", () => ({
  getSessionUser: mocks.getSessionUser,
}))

vi.mock("@/modules/access/user-modules", () => ({
  getEnabledModules: mocks.getEnabledModules,
}))

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  notFound: mocks.notFound,
}))

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}))

vi.mock("@/server/db", () => ({
  prisma: {
    studioAiSettings: {
      upsert: mocks.upsertAiSettings,
      findUnique: mocks.findUniqueAiSettings,
    },
  },
}))

import { getStudioUser, requireStudioUser } from "./access"
import {
  DEFAULT_AI_SETTINGS,
  getAiCredentials,
  getAiSettingsView,
} from "./ai-settings"
import { saveAiSettings, saveMuseSettings } from "./ai-settings-actions"
import { encryptSecret } from "./secret"

describe("Task 3: Studio access & AI settings", () => {
  const TEST_SECRET_KEY = Buffer.alloc(32, 9).toString("base64")

  beforeEach(() => {
    vi.resetAllMocks()
    process.env.STUDIO_SECRET_KEY = TEST_SECRET_KEY
    mocks.getSessionUser.mockResolvedValue({
      id: "user-1",
      name: "User One",
      email: "user1@example.com",
      role: "user",
      banned: false,
      image: null,
    })
    mocks.getEnabledModules.mockResolvedValue(["youtube"])
    mocks.upsertAiSettings.mockResolvedValue({})
    mocks.findUniqueAiSettings.mockResolvedValue(null)
  })

  describe("access helpers", () => {
    it("getStudioUser trả null khi chưa đăng nhập", async () => {
      mocks.getSessionUser.mockResolvedValue(null)
      const res = await getStudioUser()
      expect(res).toBeNull()
    })

    it("getStudioUser trả null khi user không có module youtube", async () => {
      mocks.getEnabledModules.mockResolvedValue(["calendar"])
      const res = await getStudioUser()
      expect(res).toBeNull()
    })

    it("getStudioUser trả user khi có module youtube", async () => {
      mocks.getEnabledModules.mockResolvedValue(["youtube", "ai-engineer"])
      const res = await getStudioUser()
      expect(res).toEqual(
        expect.objectContaining({ id: "user-1", role: "user" })
      )
    })

    it("getStudioUser cho phép admin truy cập dù danh sách module rỗng", async () => {
      mocks.getSessionUser.mockResolvedValue({
        id: "admin-1",
        name: "Admin",
        email: "admin@example.com",
        role: "admin",
        banned: false,
        image: null,
      })
      mocks.getEnabledModules.mockResolvedValue([])
      const res = await getStudioUser()
      expect(res).toEqual(
        expect.objectContaining({ id: "admin-1", role: "admin" })
      )
    })

    it("requireStudioUser chuyển hướng sang /sign-in khi chưa đăng nhập", async () => {
      mocks.getSessionUser.mockResolvedValue(null)
      mocks.redirect.mockImplementation(() => {
        throw new Error("NEXT_REDIRECT")
      })
      await expect(requireStudioUser()).rejects.toThrow("NEXT_REDIRECT")
      expect(mocks.redirect).toHaveBeenCalledWith("/sign-in")
    })

    it("requireStudioUser gọi notFound khi user không có quyền youtube", async () => {
      mocks.getEnabledModules.mockResolvedValue([])
      mocks.notFound.mockImplementation(() => {
        throw new Error("NEXT_NOT_FOUND")
      })
      await expect(requireStudioUser()).rejects.toThrow("NEXT_NOT_FOUND")
      expect(mocks.notFound).toHaveBeenCalled()
    })

    it("requireStudioUser trả user khi hợp lệ", async () => {
      mocks.getEnabledModules.mockResolvedValue(["youtube"])
      const res = await requireStudioUser()
      expect(res.id).toBe("user-1")
    })
  })

  describe("saveAiSettings action", () => {
    const validPayload = {
      baseUrl: "https://api.shopaikey.com/v1",
      model: "gpt-5",
      defaultLanguage: "vi",
      clipTimeoutSec: 180,
    }

    it("từ chối khi chưa có quyền truy cập youtube", async () => {
      mocks.getEnabledModules.mockResolvedValue([])
      const res = await saveAiSettings(validPayload)
      expect(res).toEqual({ ok: false, code: "FORBIDDEN" })
      expect(mocks.upsertAiSettings).not.toHaveBeenCalled()
    })

    it("từ chối baseUrl không phải https (ngoại trừ localhost/127.0.0.1)", async () => {
      const invalidUrls = [
        "ftp://api.shopaikey.com/v1",
        "http://api.shopaikey.com/v1",
        "http://example.com/v1",
        "not-a-valid-url",
        "http://user:pass@localhost:11434/v1",
      ]
      for (const url of invalidUrls) {
        const res = await saveAiSettings({ ...validPayload, baseUrl: url })
        expect(res).toEqual({ ok: false, code: "INVALID" })
      }
      expect(mocks.upsertAiSettings).not.toHaveBeenCalled()
    })

    it("chấp nhận https và bỏ dấu gạch chéo cuối", async () => {
      const res = await saveAiSettings({
        ...validPayload,
        baseUrl: "https://api.shopaikey.com/v1///",
      })
      expect(res).toEqual({ ok: true })
      expect(mocks.upsertAiSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "user-1" },
          update: expect.objectContaining({
            baseUrl: "https://api.shopaikey.com/v1",
          }),
        })
      )
    })

    it("chấp nhận http trên localhost và 127.0.0.1", async () => {
      const validLocalUrls = [
        "http://localhost:11434/v1/",
        "http://127.0.0.1:8000",
      ]
      for (const url of validLocalUrls) {
        const res = await saveAiSettings({ ...validPayload, baseUrl: url })
        expect(res).toEqual({ ok: true })
      }
    })

    it("từ chối model không hợp lệ", async () => {
      const invalidModels = ["", "   ", "m".repeat(121)]
      for (const model of invalidModels) {
        const res = await saveAiSettings({ ...validPayload, model })
        expect(res).toEqual({ ok: false, code: "INVALID" })
      }
      expect(mocks.upsertAiSettings).not.toHaveBeenCalled()
    })

    it("từ chối defaultLanguage lạ", async () => {
      const invalidLangs = ["fr", "de", "", "vie"]
      for (const defaultLanguage of invalidLangs) {
        const res = await saveAiSettings({ ...validPayload, defaultLanguage })
        expect(res).toEqual({ ok: false, code: "INVALID" })
      }
      expect(mocks.upsertAiSettings).not.toHaveBeenCalled()
    })

    it("từ chối clipTimeoutSec ngoài khoảng 60..900 hoặc không phải số nguyên", async () => {
      const invalidTimeouts = [59, 901, 180.5, 0, -100]
      for (const clipTimeoutSec of invalidTimeouts) {
        const res = await saveAiSettings({ ...validPayload, clipTimeoutSec })
        expect(res).toEqual({ ok: false, code: "INVALID" })
      }
      expect(mocks.upsertAiSettings).not.toHaveBeenCalled()
    })

    it("từ chối apiKey vượt quá 500 ký tự", async () => {
      const res = await saveAiSettings({
        ...validPayload,
        apiKey: "k".repeat(501),
      })
      expect(res).toEqual({ ok: false, code: "INVALID" })
      expect(mocks.upsertAiSettings).not.toHaveBeenCalled()
    })

    it("lưu key mới dưới dạng mã hóa và lưu đúng apiKeyLast4", async () => {
      const res = await saveAiSettings({
        ...validPayload,
        apiKey: "sk-test-abcd1234",
      })
      expect(res).toEqual({ ok: true })
      expect(mocks.upsertAiSettings).toHaveBeenCalledTimes(1)
      const call = mocks.upsertAiSettings.mock.calls[0][0]

      expect(call.create.apiKeyEnc).toMatch(/^v1:/)
      expect(call.create.apiKeyEnc).not.toContain("sk-test-abcd1234")
      expect(call.create.apiKeyLast4).toBe("1234")

      expect(call.update.apiKeyEnc).toMatch(/^v1:/)
      expect(call.update.apiKeyEnc).not.toContain("sk-test-abcd1234")
      expect(call.update.apiKeyLast4).toBe("1234")
    })

    it("không ghi đè apiKeyEnc và apiKeyLast4 khi apiKey rỗng hoặc undefined", async () => {
      for (const apiKey of ["", "   ", undefined]) {
        vi.clearAllMocks()
        mocks.getSessionUser.mockResolvedValue({
          id: "user-1",
          name: "User One",
          email: "user1@example.com",
          role: "user",
          banned: false,
          image: null,
        })
        mocks.getEnabledModules.mockResolvedValue(["youtube"])

        const res = await saveAiSettings({
          ...validPayload,
          apiKey,
        })
        expect(res).toEqual({ ok: true })
        expect(mocks.upsertAiSettings).toHaveBeenCalledTimes(1)
        const call = mocks.upsertAiSettings.mock.calls[0][0]

        expect("apiKeyEnc" in call.update).toBe(false)
        expect("apiKeyLast4" in call.update).toBe(false)
      }
    })

    it("gọi revalidatePath('/youtube/settings') và trả chính xác { ok: true }", async () => {
      const res = await saveAiSettings(validPayload)
      expect(res).toEqual({ ok: true })
      expect(Object.keys(res)).toEqual(["ok"])
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/youtube/settings")
    })
  })

  describe("ai-settings readers", () => {
    it("getAiSettingsView trả DEFAULT_AI_SETTINGS khi chưa có cấu hình", async () => {
      mocks.findUniqueAiSettings.mockResolvedValue(null)
      const view = await getAiSettingsView("user-1")
      expect(view).toEqual(DEFAULT_AI_SETTINGS)
      expect(view.baseUrl).toBe("https://api.shopaikey.com/v1")
      expect(view.model).toBe("gpt-5")
      expect(view.keyLast4).toBeNull()
      expect(view.defaultLanguage).toBe("vi")
      expect(view.clipTimeoutSec).toBe(180)
      expect(view.museBrowserHidden).toBe(true)
    })

    it("getAiSettingsView trả thông tin an toàn, tuyệt đối không lộ apiKeyEnc hay apiKey", async () => {
      mocks.findUniqueAiSettings.mockResolvedValue({
        userId: "user-1",
        baseUrl: "https://custom.ai.com/v1",
        model: "custom-model",
        apiKeyEnc: "v1:sensitive-encrypted-data",
        apiKeyLast4: "9999",
        defaultLanguage: "en",
        clipTimeoutSec: 240,
        museBrowserHidden: false,
        updatedAt: new Date(),
      })
      const view = await getAiSettingsView("user-1")
      expect(view).toEqual({
        baseUrl: "https://custom.ai.com/v1",
        model: "custom-model",
        keyLast4: "9999",
        defaultLanguage: "en",
        clipTimeoutSec: 240,
        museBrowserHidden: false,
      })
      expect("apiKeyEnc" in (view as unknown as Record<string, unknown>)).toBe(false)
      expect("apiKey" in (view as unknown as Record<string, unknown>)).toBe(false)
    })

    it("saveMuseSettings lưu clipTimeoutSec và museBrowserHidden", async () => {
      const res = await saveMuseSettings({
        clipTimeoutSec: 240,
        museBrowserHidden: false,
      })
      expect(res).toEqual({ ok: true })
      expect(mocks.upsertAiSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "user-1" },
          update: expect.objectContaining({
            clipTimeoutSec: 240,
            museBrowserHidden: false,
          }),
        })
      )
    })

    it("getAiCredentials trả null khi không có record hoặc không có apiKeyEnc", async () => {
      mocks.findUniqueAiSettings.mockResolvedValue(null)
      expect(await getAiCredentials("user-1")).toBeNull()

      mocks.findUniqueAiSettings.mockResolvedValue({
        userId: "user-1",
        baseUrl: "https://custom.ai.com/v1",
        model: "custom-model",
        apiKeyEnc: null,
      })
      expect(await getAiCredentials("user-1")).toBeNull()
    })

    it("getAiCredentials giải mã thành công apiKey cho worker", async () => {
      const plainKey = "sk-worker-key-12345"
      const enc = encryptSecret(plainKey)

      mocks.findUniqueAiSettings.mockResolvedValue({
        userId: "user-1",
        baseUrl: "https://custom.ai.com/v1",
        model: "custom-model",
        apiKeyEnc: enc,
      })

      const cred = await getAiCredentials("user-1")
      expect(cred).toEqual({
        baseUrl: "https://custom.ai.com/v1",
        model: "custom-model",
        apiKey: plainKey,
      })
    })
  })
})
