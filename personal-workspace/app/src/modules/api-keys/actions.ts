"use server"

import { revalidatePath } from "next/cache"
import {
  createProviderModel,
  deleteProviderModel,
  toApiProviderView,
  toggleProviderModel,
  updateProviderModel,
} from "./api-keys-repo"
import { getProviderDefinition, type ProviderType } from "./registry"
import { testProviderConnection } from "./testing"
import { discoverModels } from "./model-discovery"
import { decryptSecret, encryptSecret, last4 } from "./secret"
import type {
  ActionResult,
  ApiProviderModelView,
  ApiProviderView,
  CreateApiProviderInput,
  CreateProviderModelInput,
  UpdateApiProviderInput,
  UpdateProviderModelInput,
} from "./types"
import { validateAndNormalizeBaseUrl } from "./validation"
import { prisma } from "@/server/db"
import { requireUser } from "@/server/session"

export async function listApiProviderModelsAction(id: string): Promise<ActionResult<string[]>> {
  const user = await requireUser()
  if (typeof id !== "string" || !id.trim()) {
    return { ok: false, code: "INVALID_ID", message: "Mã provider không hợp lệ." }
  }
  const row = await prisma.apiProvider.findFirst({
    where: { id, userId: user.id },
    select: { providerType: true, baseUrl: true, apiKeyEnc: true },
  })
  if (!row) return { ok: false, code: "NOT_FOUND", message: "Không tìm thấy API provider." }
  if (row.providerType !== "deepseek" && row.providerType !== "openai_compatible") {
    return { ok: false, code: "NOT_SUPPORTED", message: "Provider này chưa hỗ trợ lấy danh sách model." }
  }
  if (!row.apiKeyEnc) return { ok: false, code: "MISSING_KEY", message: "Vui lòng lưu API key trước." }
  let apiKey: string
  try {
    apiKey = decryptSecret(row.apiKeyEnc)
  } catch {
    return { ok: false, code: "DECRYPTION_ERROR", message: "Không thể giải mã API key đã lưu." }
  }
  return discoverModels({ baseUrl: row.baseUrl, apiKey })
}

/**
 * Tạo mới một API Provider.
 */
export async function createApiProviderAction(
  input: CreateApiProviderInput
): Promise<ActionResult<ApiProviderView>> {
  const user = await requireUser()

  if (!input || typeof input !== "object") {
    return { ok: false, code: "INVALID_INPUT", message: "Dữ liệu gửi lên không hợp lệ." }
  }

  const name = typeof input.name === "string" ? input.name.trim() : ""
  if (!name || name.length > 100) {
    return {
      ok: false,
      code: "INVALID_NAME",
      message: "Tên provider phải từ 1 đến 100 ký tự.",
    }
  }

  const def = getProviderDefinition(input.providerType)
  if (!def) {
    return {
      ok: false,
      code: "INVALID_TYPE",
      message: "Loại provider không hợp lệ hoặc chưa được hỗ trợ.",
    }
  }

  let baseUrl = typeof input.baseUrl === "string" ? input.baseUrl.trim() : ""
  if (!baseUrl && def.defaultBaseUrl) {
    baseUrl = def.defaultBaseUrl
  }

  if (!baseUrl && def.isBaseUrlRequired) {
    return {
      ok: false,
      code: "MISSING_BASE_URL",
      message: "Base URL là bắt buộc đối với loại provider này.",
    }
  }

  const urlValidation = validateAndNormalizeBaseUrl(baseUrl, def.id)
  if (!urlValidation.ok || !urlValidation.url) {
    return {
      ok: false,
      code: "INVALID_BASE_URL",
      message: urlValidation.error || "Base URL không hợp lệ.",
    }
  }
  const cleanBaseUrl = urlValidation.url

  let defaultModel: string | null = null
  let isDefaultAi = false

  if (def.isAiProvider) {
    const rawModel =
      typeof input.defaultModel === "string" ? input.defaultModel.trim() : ""
    if (rawModel) {
      if (rawModel.length > 120) {
        return {
          ok: false,
          code: "INVALID_MODEL",
          message: "Tên mô hình mặc định không được vượt quá 120 ký tự.",
        }
      }
      defaultModel = rawModel
    } else if (def.defaultModel) {
      defaultModel = def.defaultModel
    }

    // Nếu đây là AI provider đầu tiên của user, tự động đặt làm default
    const existingDefault = await prisma.apiProvider.findFirst({
      where: { userId: user.id, isDefaultAi: true },
    })
    if (!existingDefault) {
      isDefaultAi = true
    }
  }

  const rawKey = typeof input.apiKey === "string" ? input.apiKey.trim() : ""
  if (rawKey.length > 1000) {
    return {
      ok: false,
      code: "KEY_TOO_LONG",
      message: "API key không được vượt quá 1000 ký tự.",
    }
  }

  let apiKeyEnc: string | null = null
  let apiKeyLast4: string | null = null
  let status: "configured" | "missing" = "missing"

  if (rawKey) {
    apiKeyEnc = encryptSecret(rawKey)
    apiKeyLast4 = last4(rawKey)
    status = "configured"
  }

  const description =
    typeof input.description === "string" && input.description.trim()
      ? input.description.trim().slice(0, 500)
      : null

  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.apiProvider.create({
      data: {
        userId: user.id,
        name,
        providerType: def.id,
        baseUrl: cleanBaseUrl,
        defaultModel,
        apiKeyEnc,
        apiKeyLast4,
        status,
        isDefaultAi,
        description,
      },
    })

    // Nếu là AI provider, tự động tạo model đầu tiên
    const initialModelsToCreate: Array<{ name: string; modelKey: string }> = []
    if (def.isAiProvider) {
      if (Array.isArray(input.initialModels) && input.initialModels.length > 0) {
        initialModelsToCreate.push(...input.initialModels)
      } else if (defaultModel) {
        initialModelsToCreate.push({ name: defaultModel, modelKey: defaultModel })
      }
    }

    for (const m of initialModelsToCreate) {
      if (m.name.trim() && m.modelKey.trim()) {
        await tx.apiProviderModel.create({
          data: {
            providerId: created.id,
            name: m.name.trim(),
            modelKey: m.modelKey.trim(),
            isEnabled: true,
          },
        })
      }
    }

    return tx.apiProvider.findUnique({
      where: { id: created.id },
      include: { models: { orderBy: { createdAt: "asc" } } },
    })
  })

  if (!row) {
    return { ok: false, code: "CREATE_FAILED", message: "Không thể tạo API provider." }
  }

  revalidatePath("/settings/api-keys")
  revalidatePath("/youtube/settings")

  return {
    ok: true,
    data: toApiProviderView(row),
    message: "Đã thêm API provider thành công.",
  }
}

/**
 * Cập nhật cấu hình một API Provider.
 * Provider Type CỐ ĐỊNH, không cho phép đổi type sau khi tạo.
 * Nếu không nhập API key mới, khóa hiện tại được bảo toàn nguyên vẹn.
 */
export async function updateApiProviderAction(
  id: string,
  input: UpdateApiProviderInput
): Promise<ActionResult<ApiProviderView>> {
  const user = await requireUser()

  if (!id || typeof id !== "string") {
    return { ok: false, code: "INVALID_ID", message: "Mã provider không hợp lệ." }
  }

  const existing = await prisma.apiProvider.findFirst({
    where: { id, userId: user.id },
    include: { models: { orderBy: { createdAt: "asc" } } },
  })

  if (!existing) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Không tìm thấy API provider cần chỉnh sửa.",
    }
  }

  // Provider Type giữ nguyên như đã tạo, không nhận override từ input
  const def = getProviderDefinition(existing.providerType)
  const name = typeof input.name === "string" ? input.name.trim() : ""
  if (!name || name.length > 100) {
    return {
      ok: false,
      code: "INVALID_NAME",
      message: "Tên provider phải từ 1 đến 100 ký tự.",
    }
  }

  let baseUrl = typeof input.baseUrl === "string" ? input.baseUrl.trim() : ""
  if (!baseUrl && def?.defaultBaseUrl) {
    baseUrl = def.defaultBaseUrl
  }

  if (!baseUrl && def?.isBaseUrlRequired) {
    return {
      ok: false,
      code: "MISSING_BASE_URL",
      message: "Base URL là bắt buộc đối với loại provider này.",
    }
  }

  const urlValidation = validateAndNormalizeBaseUrl(baseUrl, def?.id)
  if (!urlValidation.ok || !urlValidation.url) {
    return {
      ok: false,
      code: "INVALID_BASE_URL",
      message: urlValidation.error || "Base URL không hợp lệ.",
    }
  }
  const cleanBaseUrl = urlValidation.url

  let defaultModel: string | null = null
  if (def?.isAiProvider) {
    const rawModel =
      typeof input.defaultModel === "string" ? input.defaultModel.trim() : ""
    if (rawModel) {
      if (rawModel.length > 120) {
        return {
          ok: false,
          code: "INVALID_MODEL",
          message: "Tên mô hình mặc định không được vượt quá 120 ký tự.",
        }
      }
      defaultModel = rawModel
    } else if (def.defaultModel) {
      defaultModel = def.defaultModel
    }
  }

  const rawKey = typeof input.apiKey === "string" ? input.apiKey.trim() : ""
  if (rawKey.length > 1000) {
    return {
      ok: false,
      code: "KEY_TOO_LONG",
      message: "API key không được vượt quá 1000 ký tự.",
    }
  }

  const description =
    typeof input.description === "string" && input.description.trim()
      ? input.description.trim().slice(0, 500)
      : null

  const updateData: {
    name: string
    baseUrl: string
    defaultModel: string | null
    description: string | null
    apiKeyEnc?: string
    apiKeyLast4?: string
    status?: string
    errorMessage?: string | null
  } = {
    name,
    baseUrl: cleanBaseUrl,
    defaultModel,
    description,
  }

  if (rawKey !== "") {
    updateData.apiKeyEnc = encryptSecret(rawKey)
    updateData.apiKeyLast4 = last4(rawKey)
    updateData.status = "configured"
    updateData.errorMessage = null
  }

  const updated = await prisma.apiProvider.update({
    where: { id: existing.id },
    data: updateData,
    include: { models: { orderBy: { createdAt: "asc" } } },
  })

  revalidatePath("/settings/api-keys")
  revalidatePath("/youtube/settings")

  return {
    ok: true,
    data: toApiProviderView(updated),
    message: "Cập nhật thông tin API provider thành công.",
  }
}

/**
 * Lấy API key thô của provider sau khi người dùng đã xác nhận trên modal.
 * TUYỆT ĐỐI chỉ trả về cho owner của provider.
 */
export async function revealApiProviderKeyAction(
  providerId: string
): Promise<ActionResult<{ apiKey: string }>> {
  const user = await requireUser()

  if (!providerId || typeof providerId !== "string") {
    return { ok: false, code: "INVALID_ID", message: "Mã provider không hợp lệ." }
  }

  const provider = await prisma.apiProvider.findFirst({
    where: { id: providerId, userId: user.id },
  })

  if (!provider) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Không tìm thấy provider hoặc bạn không có quyền truy cập khóa này.",
    }
  }

  if (!provider.apiKeyEnc) {
    return {
      ok: false,
      code: "MISSING_KEY",
      message: "Provider này chưa lưu API key nào.",
    }
  }

  try {
    const plainKey = decryptSecret(provider.apiKeyEnc)
    return {
      ok: true,
      data: { apiKey: plainKey },
      message: "Đã tải API key thành công.",
    }
  } catch {
    return {
      ok: false,
      code: "DECRYPTION_ERROR",
      message: "Không thể giải mã API key đã lưu trên hệ thống.",
    }
  }
}

/**
 * Thêm một model mới cho AI Provider.
 */
export async function addProviderModelAction(
  input: CreateProviderModelInput
): Promise<ActionResult<ApiProviderModelView>> {
  const user = await requireUser()
  try {
    const model = await createProviderModel(user.id, input)
    revalidatePath("/settings/api-keys")
    revalidatePath("/youtube/settings")
    return {
      ok: true,
      data: model,
      message: `Đã thêm model "${model.name}".`,
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Không thể thêm model."
    return { ok: false, code: "ADD_MODEL_FAILED", message: msg }
  }
}

/**
 * Cập nhật thông tin model.
 */
export async function updateProviderModelAction(
  input: UpdateProviderModelInput
): Promise<ActionResult<ApiProviderModelView>> {
  const user = await requireUser()
  try {
    const model = await updateProviderModel(user.id, input)
    revalidatePath("/settings/api-keys")
    revalidatePath("/youtube/settings")
    return {
      ok: true,
      data: model,
      message: `Đã cập nhật model "${model.name}".`,
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Không thể cập nhật model."
    return { ok: false, code: "UPDATE_MODEL_FAILED", message: msg }
  }
}

/**
 * Xóa một model khỏi provider.
 */
export async function deleteProviderModelAction(
  modelId: string
): Promise<ActionResult> {
  const user = await requireUser()
  try {
    await deleteProviderModel(user.id, modelId)
    revalidatePath("/settings/api-keys")
    revalidatePath("/youtube/settings")
    return {
      ok: true,
      message: "Đã xóa model thành công.",
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Không thể xóa model."
    return { ok: false, code: "DELETE_MODEL_FAILED", message: msg }
  }
}

/**
 * Bật/tắt trạng thái model.
 */
export async function toggleProviderModelAction(
  modelId: string
): Promise<ActionResult<ApiProviderModelView>> {
  const user = await requireUser()
  try {
    const model = await toggleProviderModel(user.id, modelId)
    revalidatePath("/settings/api-keys")
    revalidatePath("/youtube/settings")
    return {
      ok: true,
      data: model,
      message: `Đã ${model.isEnabled ? "kích hoạt" : "vô hiệu hóa"} model "${model.name}".`,
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Không thể đổi trạng thái model."
    return { ok: false, code: "TOGGLE_MODEL_FAILED", message: msg }
  }
}

/**
 * Lưu lựa chọn Provider và Model cụ thể cho YouTube Scriptwriter.
 */
export async function saveStudioAiSelectionAction(input: {
  providerId: string | null
  modelId: string | null
}): Promise<ActionResult> {
  const user = await requireUser()

  if (input.providerId) {
    const provider = await prisma.apiProvider.findFirst({
      where: { id: input.providerId, userId: user.id },
      include: { models: true },
    })
    if (!provider) {
      return { ok: false, code: "NOT_FOUND", message: "Không tìm thấy provider đã chọn." }
    }
    const def = getProviderDefinition(provider.providerType)
    if (!def?.isAiProvider) {
      return { ok: false, code: "INVALID_TYPE", message: "Chỉ có thể chọn provider AI cho Scriptwriter." }
    }

    if (input.modelId) {
      const model = provider.models.find((m) => m.id === input.modelId)
      if (!model) {
        return { ok: false, code: "INVALID_MODEL", message: "Model đã chọn không thuộc provider này." }
      }
    }
  }

  await prisma.studioAiSettings.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-5",
      selectedProviderId: input.providerId,
      selectedModelId: input.modelId,
    },
    update: {
      selectedProviderId: input.providerId,
      selectedModelId: input.modelId,
    },
  })

  revalidatePath("/settings/api-keys")
  revalidatePath("/youtube/settings")

  return {
    ok: true,
    message: "Đã lưu lựa chọn AI cho YouTube Scriptwriter.",
  }
}

/**
 * Lưu lựa chọn Provider và Model cho AI tạo ảnh của YouTube Studio.
 */
export async function saveStudioImageAiSelectionAction(input: {
  providerId: string | null
  modelId: string | null
}): Promise<ActionResult> {
  const user = await requireUser()

  if (input.providerId) {
    const provider = await prisma.apiProvider.findFirst({
      where: { id: input.providerId, userId: user.id },
      include: { models: true },
    })
    if (!provider) {
      return { ok: false, code: "NOT_FOUND", message: "Không tìm thấy provider đã chọn." }
    }
    if (!getProviderDefinition(provider.providerType)?.isAiProvider) {
      return { ok: false, code: "INVALID_TYPE", message: "Chỉ có thể chọn provider AI để tạo ảnh." }
    }
    if (input.modelId && !provider.models.some((m) => m.id === input.modelId)) {
      return { ok: false, code: "INVALID_MODEL", message: "Model đã chọn không thuộc provider này." }
    }
  }

  const imageProviderId = input.providerId
  const imageModelId = input.providerId ? input.modelId : null
  await prisma.studioAiSettings.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-5",
      imageProviderId,
      imageModelId,
    },
    update: { imageProviderId, imageModelId },
  })

  revalidatePath("/youtube/settings")
  return { ok: true, message: "Đã lưu cấu hình AI tạo ảnh." }
}

/**
 * Xóa một API Provider sau khi đã xác nhận.
 * Chặn xóa nếu provider đang được YouTube Scriptwriter chọn.
 */
export async function deleteApiProviderAction(
  id: string
): Promise<ActionResult> {
  const user = await requireUser()

  if (!id || typeof id !== "string") {
    return { ok: false, code: "INVALID_ID", message: "Mã provider không hợp lệ." }
  }

  const existing = await prisma.apiProvider.findFirst({
    where: { id, userId: user.id },
  })

  if (!existing) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Không tìm thấy API provider cần xóa.",
    }
  }

  if (existing.isDefaultAi) {
    const otherAi = await prisma.apiProvider.findFirst({
      where: {
        userId: user.id,
        id: { not: existing.id },
        providerType: { in: ["deepseek", "openai_compatible"] },
      },
    })
    if (otherAi) {
      return {
        ok: false,
        code: "CANNOT_DELETE_DEFAULT",
        message:
          "Provider này đang là mặc định cho YouTube Scriptwriter. Vui lòng chọn một provider AI khác làm mặc định trước khi xóa.",
      }
    }
  }

  // Kiểm tra xem provider có đang được chọn bởi YouTube Scriptwriter không
  const studio = await prisma.studioAiSettings.findUnique({
    where: { userId: user.id },
  })
  if (studio?.selectedProviderId === existing.id) {
    return {
      ok: false,
      code: "CANNOT_DELETE_SELECTED",
      message:
        "Provider này đang được chọn cho YouTube Scriptwriter. Vui lòng chọn provider khác trong YouTube Settings trước khi xóa.",
    }
  }

  await prisma.apiProvider.delete({
    where: { id: existing.id },
  })

  revalidatePath("/settings/api-keys")
  revalidatePath("/youtube/settings")

  return {
    ok: true,
    message: "Đã xóa API provider.",
  }
}

/**
 * Đặt một AI Provider làm mặc định (cho tương thích ngược).
 */
export async function setDefaultScriptwriterAiAction(
  providerId: string
): Promise<ActionResult> {
  const user = await requireUser()

  if (!providerId || typeof providerId !== "string") {
    return { ok: false, code: "INVALID_ID", message: "Mã provider không hợp lệ." }
  }

  const target = await prisma.apiProvider.findFirst({
    where: { id: providerId, userId: user.id },
    include: { models: { orderBy: { createdAt: "asc" } } },
  })

  if (!target) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Không tìm thấy API provider.",
    }
  }

  const def = getProviderDefinition(target.providerType)
  if (!def?.isAiProvider) {
    return {
      ok: false,
      code: "NOT_AI_PROVIDER",
      message: "Chỉ có thể đặt provider AI làm mặc định cho YouTube Scriptwriter.",
    }
  }

  const firstModelId = target.models[0]?.id ?? null

  await prisma.$transaction([
    prisma.apiProvider.updateMany({
      where: { userId: user.id, isDefaultAi: true },
      data: { isDefaultAi: false },
    }),
    prisma.apiProvider.update({
      where: { id: target.id },
      data: { isDefaultAi: true },
    }),
    prisma.studioAiSettings.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        baseUrl: target.baseUrl,
        model: target.models[0]?.modelKey ?? target.defaultModel ?? "gpt-5",
        selectedProviderId: target.id,
        selectedModelId: firstModelId,
      },
      update: {
        selectedProviderId: target.id,
        selectedModelId: firstModelId,
      },
    }),
  ])

  revalidatePath("/settings/api-keys")
  revalidatePath("/youtube/settings")

  return {
    ok: true,
    message: `Đã đặt "${target.name}" làm provider cho YouTube Scriptwriter.`,
  }
}

/**
 * Kiểm tra kết nối tới API provider nếu provider có adapter hỗ trợ.
 */
export async function testApiProviderConnectionAction(
  id: string
): Promise<ActionResult<{ status: "configured" | "error" }>> {
  const user = await requireUser()

  if (!id || typeof id !== "string") {
    return { ok: false, code: "INVALID_ID", message: "Mã provider không hợp lệ." }
  }

  const row = await prisma.apiProvider.findFirst({
    where: { id, userId: user.id },
    include: { models: true },
  })

  if (!row) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Không tìm thấy API provider.",
    }
  }

  const def = getProviderDefinition(row.providerType)
  if (!def || !def.supportsTestConnection) {
    return {
      ok: false,
      code: "NOT_SUPPORTED",
      message:
        "Loại provider này hiện chưa hỗ trợ kiểm tra kết nối tự động trong phase này.",
    }
  }

  if (!row.apiKeyEnc) {
    return {
      ok: false,
      code: "MISSING_KEY",
      message: "Provider chưa có API key. Vui lòng cập nhật API key trước.",
    }
  }

  let plainKey = ""
  try {
    plainKey = decryptSecret(row.apiKeyEnc)
  } catch {
    await prisma.apiProvider.update({
      where: { id: row.id },
      data: {
        status: "error",
        errorMessage: "Không thể giải mã API key đã lưu.",
        lastTestedAt: new Date(),
      },
    })
    revalidatePath("/settings/api-keys")
    return {
      ok: false,
      code: "DECRYPTION_ERROR",
      message: "Không thể giải mã khóa bí mật đã lưu trên hệ thống.",
    }
  }

  const testResult = await testProviderConnection(row.providerType as ProviderType, {
    baseUrl: row.baseUrl,
    apiKey: plainKey,
    model: row.models[0]?.modelKey ?? row.defaultModel,
  })

  const newStatus = testResult.ok ? "configured" : "error"
  const errorMessage = testResult.ok ? null : testResult.message

  await prisma.apiProvider.update({
    where: { id: row.id },
    data: {
      status: newStatus,
      errorMessage,
      lastTestedAt: new Date(),
    },
  })

  revalidatePath("/settings/api-keys")

  if (testResult.ok) {
    return {
      ok: true,
      data: { status: "configured" },
      message: testResult.message,
    }
  }

  return {
    ok: false,
    code: "CONNECTION_FAILED",
    message: testResult.message,
  }
}
