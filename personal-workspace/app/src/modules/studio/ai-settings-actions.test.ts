import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  getEnabledModules: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
  revalidatePath: vi.fn(),
  upsertAiSettings: vi.fn(),
  findUniqueAiSettings: vi.fn(),
  updateAiSettings: vi.fn(),
  findFirstApiProvider: vi.fn(),
  findManyApiProvider: vi.fn(),
  createApiProvider: vi.fn(),
  updateApiProvider: vi.fn(),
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

vi.mock("@/server/db", () => {
  const db = {
    studioAiSettings: {
      upsert: mocks.upsertAiSettings,
      findUnique: mocks.findUniqueAiSettings,
      update: mocks.updateAiSettings,
    },
    apiProvider: {
      findFirst: mocks.findFirstApiProvider,
      findMany: mocks.findManyApiProvider,
      create: mocks.createApiProvider,
      update: mocks.updateApiProvider,
    },
    $transaction: vi.fn(async (arg) => {
      if (typeof arg === "function") {
        return arg(db)
      }
      return Promise.all(arg)
    }),
  }
  return { prisma: db }
})

import { getStudioUser, requireStudioUser } from "./access"
import {
  getAiCredentials,
  getAiSettingsView,
} from "./ai-settings"
import { saveAiSettings, saveMuseSettings } from "./ai-settings-actions"
import { encryptSecret } from "./secret"

describe("Task 3: Studio access & AI settings", () => {
  const TEST_SECRET_KEY = Buffer.alloc(32, 9).toString("base64")

  beforeEach(() => {
    vi.clearAllMocks()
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
    mocks.upsertAiSettings.mockResolvedValue({ userId: "user-1" })
    mocks.findUniqueAiSettings.mockResolvedValue(null)
    mocks.findFirstApiProvider.mockResolvedValue(null)
    mocks.findManyApiProvider.mockResolvedValue([])
  })

  describe("access helpers", () => {
    it("getStudioUser trả null khi chưa đăng nhập", async () => {
      mocks.getSessionUser.mockResolvedValue(null)
      expect(await getStudioUser()).toBeNull()
    })

    it("getStudioUser trả null khi user không có module youtube", async () => {
      mocks.getEnabledModules.mockResolvedValue(["aiEngineer"])
      expect(await getStudioUser()).toBeNull()
    })

    it("getStudioUser trả user khi có module youtube", async () => {
      const u = await getStudioUser()
      expect(u?.id).toBe("user-1")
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
      const u = await getStudioUser()
      expect(u?.role).toBe("admin")
    })

    it("requireStudioUser chuyển hướng sang /sign-in khi chưa đăng nhập", async () => {
      mocks.getSessionUser.mockResolvedValue(null)
      await expect(requireStudioUser()).rejects.toThrow("NEXT_REDIRECT:/sign-in")
      expect(mocks.redirect).toHaveBeenCalledWith("/sign-in")
    })

    it("requireStudioUser gọi notFound khi user không có quyền youtube", async () => {
      mocks.getEnabledModules.mockResolvedValue(["aiEngineer"])
      await expect(requireStudioUser()).rejects.toThrow("NEXT_NOT_FOUND")
      expect(mocks.notFound).toHaveBeenCalled()
    })

    it("requireStudioUser trả user khi hợp lệ", async () => {
      const res = await requireStudioUser()
      expect(res.id).toBe("user-1")
    })
  })

  describe("saveAiSettings action", () => {
    const validPayload = {
      defaultLanguage: "vi",
      clipTimeoutSec: 180,
    }

    it("từ chối khi chưa có quyền truy cập youtube", async () => {
      mocks.getEnabledModules.mockResolvedValue([])
      const res = await saveAiSettings(validPayload)
      expect(res).toEqual({ ok: false, code: "FORBIDDEN" })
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

    it("lưu cài đặt nghiệp vụ (defaultLanguage) thành công và gọi revalidatePath", async () => {
      const res = await saveAiSettings({
        defaultLanguage: "en",
        clipTimeoutSec: 200,
      })
      expect(res).toEqual({ ok: true })
      expect(mocks.upsertAiSettings).toHaveBeenCalledTimes(1)
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/youtube/settings")
    })
  })

  describe("ai-settings readers", () => {
    it("getAiSettingsView trả DEFAULT_AI_SETTINGS khi chưa có cấu hình", async () => {
      mocks.findUniqueAiSettings.mockResolvedValue(null)
      mocks.findFirstApiProvider.mockResolvedValue(null)

      const view = await getAiSettingsView("user-1")
      expect(view.defaultLanguage).toBe("vi")
      expect(view.clipTimeoutSec).toBe(180)
      expect(view.museBrowserHidden).toBe(true)
      expect(view.activeProvider).toBeNull()
      expect(view.keyLast4).toBeNull()
      expect(view.hasApiKey).toBe(false)
    })

    it("getAiSettingsView trả thông tin an toàn từ ApiProvider, tuyệt đối không lộ apiKeyEnc hay apiKey", async () => {
      mocks.findUniqueAiSettings.mockResolvedValue({
        userId: "user-1",
        defaultLanguage: "en",
        clipTimeoutSec: 240,
        museBrowserHidden: false,
        updatedAt: new Date(),
      })
      mocks.findFirstApiProvider.mockResolvedValue({
        id: "prov-1",
        userId: "user-1",
        name: "DeepSeek Production",
        providerType: "deepseek",
        baseUrl: "https://api.deepseek.com/v1",
        defaultModel: "deepseek-chat",
        apiKeyEnc: "v1:encrypted",
        apiKeyLast4: "9999",
        status: "configured",
        isDefaultAi: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      const view = await getAiSettingsView("user-1")
      expect(view.activeProvider).toEqual({
        id: "prov-1",
        name: "DeepSeek Production",
        providerType: "deepseek",
        baseUrl: "https://api.deepseek.com/v1",
        model: "deepseek-chat",
        status: "configured",
      })
      expect(view.defaultLanguage).toBe("en")
      expect(view.hasApiKey).toBe(true)
      expect(view.clipTimeoutSec).toBe(240)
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

    it("getAiCredentials trả null khi không có default AI provider hoặc không có apiKeyEnc", async () => {
      mocks.findFirstApiProvider.mockResolvedValue(null)
      expect(await getAiCredentials("user-1")).toBeNull()

      mocks.findFirstApiProvider.mockResolvedValue({
        id: "prov-1",
        userId: "user-1",
        name: "Custom",
        providerType: "custom",
        baseUrl: "https://api.custom.com",
        defaultModel: "model-1",
        apiKeyEnc: null,
      })
      expect(await getAiCredentials("user-1")).toBeNull()
    })

    it("getAiCredentials giải mã thành công apiKey từ default ApiProvider cho worker", async () => {
      const plainKey = "sk-worker-key-12345"
      const enc = encryptSecret(plainKey)

      mocks.findFirstApiProvider.mockResolvedValue({
        id: "prov-1",
        userId: "user-1",
        name: "Default AI",
        providerType: "openai_compatible",
        baseUrl: "https://custom.ai.com/v1",
        defaultModel: "custom-model",
        apiKeyEnc: enc,
        apiKeyLast4: "2345",
        isDefaultAi: true,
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
