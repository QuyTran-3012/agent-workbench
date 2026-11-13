import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock("@/server/session", () => ({
  requireUser: mocks.requireUser,
}))

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}))

import {
  addProviderModelAction,
  createApiProviderAction,
  deleteApiProviderAction,
  deleteProviderModelAction,
  revealApiProviderKeyAction,
  saveStudioAiSelectionAction,
  setDefaultScriptwriterAiAction,
  toggleProviderModelAction,
  updateApiProviderAction,
  updateProviderModelAction,
} from "./actions"
import {
  getApiProviderById,
  getDefaultScriptwriterAi,
  getDefaultScriptwriterAiCredentials,
  listApiProviders,
  migrateLegacyStudioAiSettings,
} from "./api-keys-repo"
import { decryptSecret, encryptSecret } from "./secret"
import { prisma } from "@/server/db"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `api-key-test-${randomUUID()}`
const email = (s: string) => `${prefix}-${s}@example.test`

describe.skipIf(!enabled)("API Keys Integration & Security Acceptance", () => {
  let userA: { id: string; email: string }
  let userB: { id: string; email: string }

  beforeAll(async () => {
    userA = await prisma.user.create({
      data: {
        id: `usr-a-${randomUUID()}`,
        email: email("a"),
        name: "User A",
      },
    })

    userB = await prisma.user.create({
      data: {
        id: `usr-b-${randomUUID()}`,
        email: email("b"),
        name: "User B",
      },
    })
  })

  afterAll(async () => {
    await prisma.apiProvider.deleteMany({
      where: { userId: { in: [userA.id, userB.id] } },
    })
    await prisma.studioAiSettings.deleteMany({
      where: { userId: { in: [userA.id, userB.id] } },
    })
    await prisma.user.deleteMany({
      where: { id: { in: [userA.id, userB.id] } },
    })
  })

  beforeEach(() => {
    mocks.requireUser.mockReset()
    mocks.revalidatePath.mockReset()
  })

  // 1 & 2. Migration legacy StudioAiSettings -> ApiProvider is idempotent and clears legacy secret
  it("migrates legacy StudioAiSettings into ApiProvider idempotently and cleans legacy secret", async () => {
    const rawLegacyKey = "sk-legacy-studio-key-12345"
    const enc = encryptSecret(rawLegacyKey)

    // Tạo bản ghi legacy trong StudioAiSettings
    await prisma.studioAiSettings.upsert({
      where: { userId: userA.id },
      create: {
        userId: userA.id,
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-4o",
        apiKeyEnc: enc,
        apiKeyLast4: "2345",
        defaultLanguage: "vi",
      },
      update: {
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-4o",
        apiKeyEnc: enc,
        apiKeyLast4: "2345",
      },
    })

    // Lần chạy 1: Thực hiện migration
    const migratedFirst = await migrateLegacyStudioAiSettings(userA.id)
    expect(migratedFirst).toBe(true)

    // Kiểm tra bản ghi trong StudioAiSettings: apiKeyEnc và apiKeyLast4 đã bị xóa (null)
    const after1 = await prisma.studioAiSettings.findUnique({
      where: { userId: userA.id },
    })
    expect(after1?.apiKeyEnc).toBeNull()
    expect(after1?.apiKeyLast4).toBeNull()
    expect(after1?.baseUrl).toBe("https://api.openai.com/v1") // Không làm mất baseUrl/model
    expect(after1?.model).toBe("gpt-4o")

    // Kiểm tra bản ghi mới trong ApiProvider
    const providersAfter1 = await prisma.apiProvider.findMany({
      where: { userId: userA.id, name: "YouTube Studio AI (migrated)" },
    })
    expect(providersAfter1.length).toBe(1)
    const migratedProvider = providersAfter1[0]
    expect(migratedProvider.providerType).toBe("openai_compatible")
    expect(migratedProvider.baseUrl).toBe("https://api.openai.com/v1")
    expect(migratedProvider.defaultModel).toBe("gpt-4o")
    expect(migratedProvider.apiKeyLast4).toBe("2345")
    expect(migratedProvider.isDefaultAi).toBe(true)
    expect(decryptSecret(migratedProvider.apiKeyEnc!)).toBe(rawLegacyKey)

    // Lần chạy 2 (Idempotency): Chạy lại không tạo thêm bản ghi nào
    const migratedSecond = await migrateLegacyStudioAiSettings(userA.id)
    expect(migratedSecond).toBe(false)

    const providersAfter2 = await prisma.apiProvider.findMany({
      where: { userId: userA.id, name: "YouTube Studio AI (migrated)" },
    })
    expect(providersAfter2.length).toBe(1)
  })

  // 3. Scriptwriter lấy credential từ API provider mặc định
  it("Scriptwriter retrieves credentials from default API provider", async () => {
    // Xóa provider cũ
    await prisma.apiProvider.deleteMany({ where: { userId: userA.id } })

    mocks.requireUser.mockResolvedValue(userA)
    const created = await createApiProviderAction({
      name: "DeepSeek Production",
      providerType: "deepseek",
      baseUrl: "https://api.deepseek.com/v1",
      apiKey: "sk-ds-real-key-9988",
      defaultModel: "deepseek-chat",
    })
    expect(created.ok).toBe(true)

    const creds = await getDefaultScriptwriterAiCredentials(userA.id)
    expect(creds).not.toBeNull()
    expect(creds?.providerName).toBe("DeepSeek Production")
    expect(creds?.baseUrl).toBe("https://api.deepseek.com/v1")
    expect(creds?.model).toBe("deepseek-chat")
    expect(creds?.apiKey).toBe("sk-ds-real-key-9988")
  })

  // 4. User A cannot read, update, or delete User B's provider (User Isolation)
  it("enforces strict user isolation: User B cannot view, update, or delete User A provider", async () => {
    mocks.requireUser.mockResolvedValue(userA)
    const created = await createApiProviderAction({
      name: "Secret User A Provider",
      providerType: "custom",
      baseUrl: "https://secure-api.example.com",
      apiKey: "secret-a-key-7777",
    })
    expect(created.ok).toBe(true)
    const provId = created.ok && created.data ? created.data.id : ""

    // User B tries to view
    const viewForB = await getApiProviderById(userB.id, provId)
    expect(viewForB).toBeNull()

    // User B tries to update
    mocks.requireUser.mockResolvedValue(userB)
    const updateAttempt = await updateApiProviderAction(provId, {
      name: "Attacked by B",
      baseUrl: "https://evil.com",
    })
    expect(updateAttempt.ok).toBe(false)
    if (!updateAttempt.ok) {
      expect(updateAttempt.code).toBe("NOT_FOUND")
    }

    // User B tries to delete
    const deleteAttempt = await deleteApiProviderAction(provId)
    expect(deleteAttempt.ok).toBe(false)
    if (!deleteAttempt.ok) {
      expect(deleteAttempt.code).toBe("NOT_FOUND")
    }

    // User A can delete their own provider
    mocks.requireUser.mockResolvedValue(userA)
    const deleteSuccess = await deleteApiProviderAction(provId)
    expect(deleteSuccess.ok).toBe(true)
  })

  // 6. YouTube base URL cannot be changed (always forced to Google official endpoint)
  it("enforces immutable YouTube Data API Base URL", async () => {
    mocks.requireUser.mockResolvedValue(userA)
    const created = await createApiProviderAction({
      name: "YouTube Malicious URL Attempt",
      providerType: "youtube",
      baseUrl: "https://attacker-domain.com/fake-youtube",
      apiKey: "AIzaSyTestKey0000",
    })

    expect(created.ok).toBe(true)
    expect(created.ok && created.data?.baseUrl).toBe("https://www.googleapis.com/youtube/v3")

    // Cập nhật cũng không thể đổi
    const updated = await updateApiProviderAction(created.ok && created.data ? created.data.id : "", {
      name: "YouTube Renamed",
      baseUrl: "https://another-attacker.com",
    })
    expect(updated.ok).toBe(true)
    expect(updated.ok && updated.data?.baseUrl).toBe("https://www.googleapis.com/youtube/v3")
  })

  // 8. Multiple AI providers possible, but only ONE is default for Scriptwriter
  it("allows multiple AI providers but exactly one default for YouTube Scriptwriter", async () => {
    await prisma.apiProvider.deleteMany({ where: { userId: userA.id } })
    mocks.requireUser.mockResolvedValue(userA)

    // Tạo provider 1: Tự động là default vì là AI provider đầu tiên
    const p1 = await createApiProviderAction({
      name: "AI 1 (DeepSeek)",
      providerType: "deepseek",
      apiKey: "sk-ds-1",
      defaultModel: "deepseek-chat",
    })
    expect(p1.ok && p1.data?.isDefaultAi).toBe(true)

    // Tạo provider 2: Không phải default
    const p2 = await createApiProviderAction({
      name: "AI 2 (OpenRouter)",
      providerType: "openai_compatible",
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "sk-or-2",
      defaultModel: "gpt-4o",
    })
    expect(p2.ok && p2.data?.isDefaultAi).toBe(false)

    // Đổi default sang provider 2
    const switchRes = await setDefaultScriptwriterAiAction(p2.ok && p2.data ? p2.data.id : "")
    expect(switchRes.ok).toBe(true)

    // Kiểm tra: provider 2 là default, provider 1 không còn là default
    const defaultAi = await getDefaultScriptwriterAi(userA.id)
    expect(defaultAi?.id).toBe(p2.ok && p2.data?.id)
    expect(defaultAi?.isDefaultAi).toBe(true)

    const list = await listApiProviders(userA.id)
    const defaults = list.filter((p) => p.isDefaultAi)
    expect(defaults.length).toBe(1)
    expect(defaults[0].id).toBe(p2.ok && p2.data?.id)

    // Chặn xóa provider đang là default khi còn provider AI khác
    const deleteDefaultAttempt = await deleteApiProviderAction(p2.ok && p2.data ? p2.data.id : "")
    expect(deleteDefaultAttempt.ok).toBe(false)
    if (!deleteDefaultAttempt.ok) {
      expect(deleteDefaultAttempt.code).toBe("CANNOT_DELETE_DEFAULT")
    }

    // Xóa provider không phải default thành công
    const deleteP1 = await deleteApiProviderAction(p1.ok && p1.data ? p1.data.id : "")
    expect(deleteP1.ok).toBe(true)
  })

  // 9. Reveal API key authorization: User A can reveal, User B cannot
  it("enforces key reveal authorization: only provider owner can reveal key", async () => {
    mocks.requireUser.mockResolvedValue(userA)
    const created = await createApiProviderAction({
      name: "Secret Key Test Provider",
      providerType: "openai_compatible",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "sk-real-super-secret-12345",
      defaultModel: "gpt-4o",
    })
    expect(created.ok).toBe(true)
    const provId = created.ok && created.data ? created.data.id : ""

    // User A reveals key -> success with exact plaintext key
    const revealA = await revealApiProviderKeyAction(provId)
    expect(revealA.ok).toBe(true)
    if (revealA.ok && revealA.data) {
      expect(revealA.data.apiKey).toBe("sk-real-super-secret-12345")
    }

    // User B attempts to reveal User A's key -> FORBIDDEN
    mocks.requireUser.mockResolvedValue(userB)
    const revealB = await revealApiProviderKeyAction(provId)
    expect(revealB.ok).toBe(false)
    if (!revealB.ok) {
      expect(revealB.code).toBe("FORBIDDEN")
    }
    expect("data" in revealB).toBe(false)

    // User B attempts with non-existent provider id -> FORBIDDEN
    const revealUnknown = await revealApiProviderKeyAction("non-existent-prov-id")
    expect(revealUnknown.ok).toBe(false)
    if (!revealUnknown.ok) {
      expect(revealUnknown.code).toBe("FORBIDDEN")
    }

    // Cleanup
    mocks.requireUser.mockResolvedValue(userA)
    await deleteApiProviderAction(provId)
  })

  // 10. Provider models CRUD & duplicate constraints
  it("manages provider models with unique constraints and toggle states", async () => {
    mocks.requireUser.mockResolvedValue(userA)
    const created = await createApiProviderAction({
      name: "Model Test Provider",
      providerType: "openai_compatible",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "sk-model-test-key",
      defaultModel: "gpt-4o",
    })
    expect(created.ok).toBe(true)
    const provId = created.ok && created.data ? created.data.id : ""

    // Initial model was created from defaultModel
    expect(created.ok && created.data?.models.length).toBe(1)
    expect(created.ok && created.data?.models[0].modelKey).toBe("gpt-4o")

    // Add new model
    const addRes = await addProviderModelAction({
      providerId: provId,
      name: "GPT-5 Preview",
      modelKey: "gpt-5-preview",
      isEnabled: true,
    })
    expect(addRes.ok).toBe(true)
    const model2Id = addRes.ok && addRes.data ? addRes.data.id : ""
    expect(addRes.ok && addRes.data?.name).toBe("GPT-5 Preview")
    expect(addRes.ok && addRes.data?.modelKey).toBe("gpt-5-preview")

    // Reject duplicate modelKey within the same provider
    const dupRes = await addProviderModelAction({
      providerId: provId,
      name: "Another GPT-5",
      modelKey: "gpt-5-preview",
    })
    expect(dupRes.ok).toBe(false)
    if (!dupRes.ok) {
      expect(dupRes.message).toContain("đã tồn tại")
    }

    // Update model name
    const updateRes = await updateProviderModelAction({
      modelId: model2Id,
      name: "GPT-5 Turbo",
    })
    expect(updateRes.ok).toBe(true)
    expect(updateRes.ok && updateRes.data?.name).toBe("GPT-5 Turbo")

    // Toggle enabled state
    const toggleRes1 = await toggleProviderModelAction(model2Id)
    expect(toggleRes1.ok).toBe(true)
    expect(toggleRes1.ok && toggleRes1.data?.isEnabled).toBe(false)

    const toggleRes2 = await toggleProviderModelAction(model2Id)
    expect(toggleRes2.ok).toBe(true)
    expect(toggleRes2.ok && toggleRes2.data?.isEnabled).toBe(true)

    // User B cannot add model to User A's provider
    mocks.requireUser.mockResolvedValue(userB)
    const userBAdd = await addProviderModelAction({
      providerId: provId,
      name: "Malicious Model",
      modelKey: "malicious-model",
    })
    expect(userBAdd.ok).toBe(false)

    // User B cannot delete User A's model
    const userBDelete = await deleteProviderModelAction(model2Id)
    expect(userBDelete.ok).toBe(false)

    // Cannot add model to non-AI provider (YouTube)
    mocks.requireUser.mockResolvedValue(userA)
    const ytProv = await createApiProviderAction({
      name: "YouTube Provider for Model Check",
      providerType: "youtube",
      apiKey: "AIzaSyTestKeyYT",
    })
    const ytProvId = ytProv.ok && ytProv.data ? ytProv.data.id : ""
    const addYtModel = await addProviderModelAction({
      providerId: ytProvId,
      name: "Fake YT Model",
      modelKey: "fake-yt-model",
    })
    expect(addYtModel.ok).toBe(false)
    if (!addYtModel.ok) {
      expect(addYtModel.message).toContain("nhà cung cấp AI")
    }

    // Cleanup
    await deleteProviderModelAction(model2Id)
    await deleteApiProviderAction(ytProvId)
    await deleteApiProviderAction(provId)
  })

  // 11. Scriptwriter selection prevents deleting active model or active provider
  it("prevents deleting model or provider actively selected by YouTube Scriptwriter", async () => {
    mocks.requireUser.mockResolvedValue(userA)
    const created = await createApiProviderAction({
      name: "Scriptwriter Selected AI",
      providerType: "deepseek",
      apiKey: "sk-ds-selected",
      defaultModel: "deepseek-chat",
    })
    expect(created.ok).toBe(true)
    const provId = created.ok && created.data ? created.data.id : ""
    const modelId = created.ok && created.data?.models[0]?.id ? created.data.models[0].id : ""

    // Select this provider & model for Studio
    const selectRes = await saveStudioAiSelectionAction({
      providerId: provId,
      modelId,
    })
    expect(selectRes.ok).toBe(true)

    // Verify view has isUsedByScriptwriter
    const providers = await listApiProviders(userA.id)
    const current = providers.find((p) => p.id === provId)
    expect(current?.isUsedByScriptwriter).toBe(true)

    // Attempting to delete the selected model must fail
    const delModelAttempt = await deleteProviderModelAction(modelId)
    expect(delModelAttempt.ok).toBe(false)
    if (!delModelAttempt.ok) {
      expect(delModelAttempt.message).toContain("YouTube Scriptwriter")
    }

    // Attempting to delete the selected provider must fail
    const delProvAttempt = await deleteApiProviderAction(provId)
    expect(delProvAttempt.ok).toBe(false)
    if (!delProvAttempt.ok) {
      expect(delProvAttempt.code).toBe("CANNOT_DELETE_SELECTED")
    }

    // Deselect provider in Studio
    const deselectRes = await saveStudioAiSelectionAction({
      providerId: null,
      modelId: null,
    })
    expect(deselectRes.ok).toBe(true)

    // Now deletion succeeds
    const delModelSuccess = await deleteProviderModelAction(modelId)
    expect(delModelSuccess.ok).toBe(true)

    const delProvSuccess = await deleteApiProviderAction(provId)
    expect(delProvSuccess.ok).toBe(true)
  })

  // 12. Provider type is strictly immutable after creation
  it("enforces immutable provider type across updates", async () => {
    mocks.requireUser.mockResolvedValue(userA)
    const created = await createApiProviderAction({
      name: "DeepSeek Immutable Type Check",
      providerType: "deepseek",
      apiKey: "sk-ds-immutable",
      defaultModel: "deepseek-chat",
    })
    expect(created.ok).toBe(true)
    const provId = created.ok && created.data ? created.data.id : ""
    expect(created.ok && created.data?.providerType).toBe("deepseek")

    // Attempt to update with malicious or altered type in payload (even if casted)
    const updateRes = await updateApiProviderAction(provId, {
      name: "Renamed DeepSeek",
      baseUrl: "https://api.deepseek.com/v1",
      // @ts-expect-error Testing runtime payload protection
      providerType: "youtube",
    })
    expect(updateRes.ok).toBe(true)
    expect(updateRes.ok && updateRes.data?.providerType).toBe("deepseek")

    const inDb = await prisma.apiProvider.findUnique({ where: { id: provId } })
    expect(inDb?.providerType).toBe("deepseek")

    await deleteApiProviderAction(provId)
  })
})
