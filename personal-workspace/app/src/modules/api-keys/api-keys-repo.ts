import { getProviderDefinition, type ProviderType } from "./registry"
import { decryptSecret, formatMaskedKey } from "./secret"
import type {
  ApiProviderModelView,
  ApiProviderView,
  CreateProviderModelInput,
  UpdateProviderModelInput,
} from "./types"
import { prisma } from "@/server/db"

interface ApiProviderDbModelRow {
  id: string
  providerId: string
  name: string
  modelKey: string
  isEnabled: boolean
  createdAt: Date
  updatedAt: Date
}

interface ApiProviderDbRow {
  id: string
  userId: string
  name: string
  providerType: string
  baseUrl: string
  defaultModel: string | null
  apiKeyEnc: string | null
  apiKeyLast4: string | null
  status: string
  isDefaultAi?: boolean
  isUsedByScriptwriter?: boolean
  errorMessage: string | null
  description: string | null
  lastTestedAt: Date | null
  createdAt: Date
  updatedAt: Date
  models?: ApiProviderDbModelRow[]
}

/**
 * Ánh xạ bản ghi cơ sở dữ liệu sang View DTO an toàn.
 * TUYỆT ĐỐI không bao gồm apiKeyEnc hay apiKey thô trong đối tượng này.
 */
export function toApiProviderView(row: ApiProviderDbRow): ApiProviderView {
  const def = getProviderDefinition(row.providerType)
  const providerType = (
    def ? row.providerType : "custom"
  ) as ProviderType

  const status =
    row.status === "configured" ||
    row.status === "missing" ||
    row.status === "error"
      ? row.status
      : row.apiKeyEnc
        ? "configured"
        : "missing"

  const models: ApiProviderModelView[] = (row.models ?? []).map((m) => ({
    id: m.id,
    providerId: m.providerId,
    name: m.name,
    modelKey: m.modelKey,
    isEnabled: m.isEnabled,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  }))

  return {
    id: row.id,
    name: row.name,
    providerType,
    providerLabel: def?.label ?? row.providerType,
    category: def?.category ?? "custom",
    isAiProvider: def?.isAiProvider ?? false,
    baseUrl: row.baseUrl,
    defaultModel: row.defaultModel,
    models,
    status,
    isDefaultAi: Boolean(row.isDefaultAi),
    isUsedByScriptwriter: Boolean(row.isUsedByScriptwriter),
    errorMessage: row.errorMessage,
    description: row.description,
    maskedKey: formatMaskedKey(row.apiKeyLast4),
    hasKey: Boolean(row.apiKeyEnc),
    supportsTestConnection: def?.supportsTestConnection ?? false,
    lastTestedAt: row.lastTestedAt ? row.lastTestedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/**
 * Migration an toàn, idempotent:
 * Chuyển secret key từ bảng StudioAiSettings cũ sang ApiProvider (loại openai_compatible).
 * Chỉ chạy nếu StudioAiSettings.apiKeyEnc vẫn tồn tại.
 * Sau khi tạo ApiProvider thành công, xóa apiKeyEnc và apiKeyLast4 khỏi StudioAiSettings trong cùng transaction.
 */
export async function migrateLegacyStudioAiSettings(userId: string): Promise<boolean> {
  const legacy = await prisma.studioAiSettings.findUnique({
    where: { userId },
  })

  if (!legacy || !legacy.apiKeyEnc) {
    return false
  }

  await prisma.$transaction(async (tx) => {
    // Kiểm tra xem đã có default AI provider chưa
    const existingDefault = await tx.apiProvider.findFirst({
      where: { userId, isDefaultAi: true },
    })

    const isFirstAi = !existingDefault

    // Tạo bản ghi ApiProvider từ dữ liệu cũ
    const createdProvider = await tx.apiProvider.create({
      data: {
        userId,
        name: "YouTube Studio AI (migrated)",
        providerType: "openai_compatible",
        baseUrl: legacy.baseUrl || "https://api.openai.com/v1",
        defaultModel: legacy.model || "gpt-5",
        apiKeyEnc: legacy.apiKeyEnc,
        apiKeyLast4: legacy.apiKeyLast4,
        status: "configured",
        isDefaultAi: isFirstAi,
        description: "Được chuyển tự động từ cấu hình cũ của YouTube Studio.",
      },
    })

    const modelName = legacy.model || "gpt-5"
    const createdModel = await tx.apiProviderModel.create({
      data: {
        providerId: createdProvider.id,
        name: modelName,
        modelKey: modelName,
        isEnabled: true,
      },
    })

    // Xóa hoàn toàn credential cũ khỏi StudioAiSettings và liên kết selectedProviderId / selectedModelId
    await tx.studioAiSettings.update({
      where: { userId },
      data: {
        apiKeyEnc: null,
        apiKeyLast4: null,
        selectedProviderId: createdProvider.id,
        selectedModelId: createdModel.id,
      },
    })
  })

  return true
}

/**
 * Liệt kê tất cả các API provider của người dùng kèm danh sách model.
 * Kết quả trả về đã được lọc và che khóa an toàn.
 */
export async function listApiProviders(
  userId: string
): Promise<ApiProviderView[]> {
  // Đảm bảo migration legacy tự động hoàn thành nếu còn key cũ
  try {
    await migrateLegacyStudioAiSettings(userId)
  } catch {
    // Tránh để lỗi migration làm gián đoạn hiển thị
  }

  const [rows, studioSettings] = await Promise.all([
    prisma.apiProvider.findMany({
      where: { userId },
      include: {
        models: {
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [
        { isDefaultAi: "desc" },
        { createdAt: "desc" },
      ],
    }),
    prisma.studioAiSettings.findUnique({
      where: { userId },
      select: { selectedProviderId: true },
    }),
  ])

  return rows.map((row) =>
    toApiProviderView({
      ...row,
      isUsedByScriptwriter: row.id === studioSettings?.selectedProviderId,
    })
  )
}

/**
 * Lấy thông tin view an toàn của một provider theo ID kèm models.
 */
export async function getApiProviderById(
  userId: string,
  id: string
): Promise<ApiProviderView | null> {
  const [row, studioSettings] = await Promise.all([
    prisma.apiProvider.findFirst({
      where: { id, userId },
      include: {
        models: {
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    prisma.studioAiSettings.findUnique({
      where: { userId },
      select: { selectedProviderId: true },
    }),
  ])

  if (!row) {
    return null
  }

  return toApiProviderView({
    ...row,
    isUsedByScriptwriter: row.id === studioSettings?.selectedProviderId,
  })
}

/**
 * Tạo mới model cho AI provider.
 */
export async function createProviderModel(
  userId: string,
  input: CreateProviderModelInput
): Promise<ApiProviderModelView> {
  const provider = await prisma.apiProvider.findFirst({
    where: { id: input.providerId, userId },
  })

  if (!provider) {
    throw new Error("Không tìm thấy API provider.")
  }

  const def = getProviderDefinition(provider.providerType)
  if (!def?.isAiProvider) {
    throw new Error("Chỉ có thể thêm mô hình cho nhà cung cấp AI.")
  }

  const name = typeof input.name === "string" ? input.name.trim() : ""
  const modelKey = typeof input.modelKey === "string" ? input.modelKey.trim() : ""

  if (!name || name.length > 100) {
    throw new Error("Tên mô hình phải từ 1 đến 100 ký tự.")
  }

  if (!modelKey || modelKey.length > 120) {
    throw new Error("Model key phải từ 1 đến 120 ký tự.")
  }

  const existing = await prisma.apiProviderModel.findUnique({
    where: {
      providerId_modelKey: {
        providerId: provider.id,
        modelKey,
      },
    },
  })

  if (existing) {
    throw new Error(`Model key "${modelKey}" đã tồn tại trong provider này.`)
  }

  const row = await prisma.apiProviderModel.create({
    data: {
      providerId: provider.id,
      name,
      modelKey,
      isEnabled: input.isEnabled ?? true,
    },
  })

  return {
    id: row.id,
    providerId: row.providerId,
    name: row.name,
    modelKey: row.modelKey,
    isEnabled: row.isEnabled,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/**
 * Cập nhật thông tin model của provider.
 */
export async function updateProviderModel(
  userId: string,
  input: UpdateProviderModelInput
): Promise<ApiProviderModelView> {
  const model = await prisma.apiProviderModel.findUnique({
    where: { id: input.modelId },
    include: { provider: true },
  })

  if (!model || model.provider.userId !== userId) {
    throw new Error("Không tìm thấy mô hình cần sửa.")
  }

  const name =
    typeof input.name === "string" ? input.name.trim() : model.name
  const modelKey =
    typeof input.modelKey === "string" ? input.modelKey.trim() : model.modelKey

  if (!name || name.length > 100) {
    throw new Error("Tên mô hình phải từ 1 đến 100 ký tự.")
  }

  if (!modelKey || modelKey.length > 120) {
    throw new Error("Model key phải từ 1 đến 120 ký tự.")
  }

  // Nếu đổi modelKey, kiểm tra xem có bị trùng lặp không
  if (modelKey !== model.modelKey) {
    const duplicate = await prisma.apiProviderModel.findUnique({
      where: {
        providerId_modelKey: {
          providerId: model.providerId,
          modelKey,
        },
      },
    })
    if (duplicate) {
      throw new Error(`Model key "${modelKey}" đã tồn tại trong provider này.`)
    }
  }

  const row = await prisma.apiProviderModel.update({
    where: { id: input.modelId },
    data: {
      name,
      modelKey,
      isEnabled: input.isEnabled ?? model.isEnabled,
    },
  })

  return {
    id: row.id,
    providerId: row.providerId,
    name: row.name,
    modelKey: row.modelKey,
    isEnabled: row.isEnabled,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/**
 * Xóa một model khỏi provider.
 * Chặn xóa nếu model này đang được chọn trực tiếp bởi YouTube Scriptwriter.
 */
export async function deleteProviderModel(
  userId: string,
  modelId: string
): Promise<void> {
  const model = await prisma.apiProviderModel.findUnique({
    where: { id: modelId },
    include: { provider: true },
  })

  if (!model || model.provider.userId !== userId) {
    throw new Error("Không tìm thấy mô hình cần xóa.")
  }

  const studioSettings = await prisma.studioAiSettings.findUnique({
    where: { userId },
  })

  if (studioSettings?.selectedModelId === modelId) {
    throw new Error(
      "Mô hình này đang được chọn cho YouTube Scriptwriter. Vui lòng chọn mô hình khác trong YouTube Settings trước khi xóa."
    )
  }

  await prisma.apiProviderModel.delete({
    where: { id: modelId },
  })
}

/**
 * Bật/tắt trạng thái isEnabled của model.
 */
export async function toggleProviderModel(
  userId: string,
  modelId: string
): Promise<ApiProviderModelView> {
  const model = await prisma.apiProviderModel.findUnique({
    where: { id: modelId },
    include: { provider: true },
  })

  if (!model || model.provider.userId !== userId) {
    throw new Error("Không tìm thấy mô hình.")
  }

  const row = await prisma.apiProviderModel.update({
    where: { id: modelId },
    data: { isEnabled: !model.isEnabled },
  })

  return {
    id: row.id,
    providerId: row.providerId,
    name: row.name,
    modelKey: row.modelKey,
    isEnabled: row.isEnabled,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/**
 * Lấy AI provider và Model được chọn cụ thể cho YouTube Scriptwriter.
 */
export async function getSelectedScriptwriterAi(
  userId: string
): Promise<{
  provider: ApiProviderView
  selectedModel: ApiProviderModelView | null
} | null> {
  try {
    await migrateLegacyStudioAiSettings(userId)
  } catch {
    // Bỏ qua lỗi migrate
  }

  const studio = await prisma.studioAiSettings.findUnique({
    where: { userId },
    include: {
      selectedProvider: {
        include: { models: { orderBy: { createdAt: "asc" } } },
      },
      selectedModel: true,
    },
  })

  if (studio?.selectedProvider) {
    const providerView = toApiProviderView({
      ...studio.selectedProvider,
      isUsedByScriptwriter: true,
    })

    const modelView = studio.selectedModel
      ? {
          id: studio.selectedModel.id,
          providerId: studio.selectedModel.providerId,
          name: studio.selectedModel.name,
          modelKey: studio.selectedModel.modelKey,
          isEnabled: studio.selectedModel.isEnabled,
          createdAt: studio.selectedModel.createdAt.toISOString(),
          updatedAt: studio.selectedModel.updatedAt.toISOString(),
        }
      : providerView.models[0] ?? null

    return {
      provider: providerView,
      selectedModel: modelView,
    }
  }

  // Fallback: Nếu chưa chọn riêng, tìm provider defaultAi hoặc provider AI đầu tiên
  const fallbackProvider = await prisma.apiProvider.findFirst({
    where: {
      userId,
      providerType: { in: ["deepseek", "openai_compatible"] },
      apiKeyEnc: { not: null },
    },
    include: { models: { orderBy: { createdAt: "asc" } } },
    orderBy: [{ isDefaultAi: "desc" }, { createdAt: "desc" }],
  })

  if (!fallbackProvider) {
    return null
  }

  const providerView = toApiProviderView({
    ...fallbackProvider,
    isUsedByScriptwriter: true,
  })

  return {
    provider: providerView,
    selectedModel: providerView.models[0] ?? null,
  }
}

/**
 * Wrapper tương thích ngược với API cũ.
 */
export async function getDefaultScriptwriterAi(
  userId: string
): Promise<ApiProviderView | null> {
  const res = await getSelectedScriptwriterAi(userId)
  return res?.provider ?? null
}

/**
 * Lấy thông tin xác thực AI cụ thể cho YouTube Scriptwriter (đọc providerId + modelId đã chọn).
 * CHÚ Ý BẢO MẬT: Hàm nội bộ chỉ chạy ở server / worker.
 */
export async function getSelectedScriptwriterAiCredentials(
  userId: string
): Promise<{
  providerId: string
  providerName: string
  baseUrl: string
  model: string
  apiKey: string
} | null> {
  try {
    await migrateLegacyStudioAiSettings(userId)
  } catch {
    // Bỏ qua lỗi
  }

  const studio = await prisma.studioAiSettings.findUnique({
    where: { userId },
    include: {
      selectedProvider: {
        include: { models: { orderBy: { createdAt: "asc" } } },
      },
      selectedModel: true,
    },
  })

  let targetProvider = studio?.selectedProvider
  let targetModelKey = studio?.selectedModel?.modelKey

  if (!targetProvider || !targetProvider.apiKeyEnc) {
    // Fallback: Tìm provider default AI
    targetProvider = await prisma.apiProvider.findFirst({
      where: {
        userId,
        providerType: { in: ["deepseek", "openai_compatible"] },
        apiKeyEnc: { not: null },
      },
      include: { models: { orderBy: { createdAt: "asc" } } },
      orderBy: [{ isDefaultAi: "desc" }, { createdAt: "desc" }],
    })
  }

  if (!targetProvider || !targetProvider.apiKeyEnc) {
    return null
  }

  if (!targetModelKey) {
    targetModelKey =
      targetProvider.models?.[0]?.modelKey ||
      targetProvider.defaultModel ||
      "gpt-5"
  }

  try {
    const apiKey = decryptSecret(targetProvider.apiKeyEnc)
    return {
      providerId: targetProvider.id,
      providerName: targetProvider.name,
      baseUrl: targetProvider.baseUrl,
      model: targetModelKey,
      apiKey,
    }
  } catch {
    return null
  }
}

/**
 * Wrapper tương thích ngược.
 */
export async function getDefaultScriptwriterAiCredentials(
  userId: string
): Promise<{
  providerId: string
  providerName: string
  baseUrl: string
  model: string
  apiKey: string
} | null> {
  return getSelectedScriptwriterAiCredentials(userId)
}

/**
 * Lấy credentials của một provider cụ thể.
 */
export async function getApiProviderCredentials(
  userId: string,
  id: string
): Promise<{
  id: string
  name: string
  providerType: ProviderType
  baseUrl: string
  defaultModel: string | null
  apiKey: string
} | null> {
  const row = await prisma.apiProvider.findFirst({
    where: { id, userId },
  })

  if (!row || !row.apiKeyEnc) {
    return null
  }

  try {
    const apiKey = decryptSecret(row.apiKeyEnc)
    return {
      id: row.id,
      name: row.name,
      providerType: row.providerType as ProviderType,
      baseUrl: row.baseUrl,
      defaultModel: row.defaultModel,
      apiKey,
    }
  } catch {
    return null
  }
}

/**
 * Trợ thủ cho YouTube Studio: lấy cấu hình YouTube Data API đang hoạt động của người dùng.
 */
export async function getActiveYouTubeApiKey(
  userId: string
): Promise<{ apiKey: string; baseUrl: string } | null> {
  const row = await prisma.apiProvider.findFirst({
    where: {
      userId,
      providerType: "youtube",
      apiKeyEnc: { not: null },
    },
    orderBy: [
      { status: "asc" },
      { updatedAt: "desc" },
    ],
  })

  if (!row || !row.apiKeyEnc) {
    return null
  }

  try {
    const apiKey = decryptSecret(row.apiKeyEnc)
    return {
      apiKey,
      baseUrl: row.baseUrl,
    }
  } catch {
    return null
  }
}

/**
 * Credentials của model tạo ảnh đã chọn trong YouTube Settings; null nếu chưa chọn hoặc thiếu key.
 * CHÚ Ý BẢO MẬT: chỉ gọi ở server/worker, không import trong src/app/** hay src/components/**.
 */
export async function getSelectedImageAiCredentials(
  userId: string
): Promise<{ baseUrl: string; model: string; apiKey: string } | null> {
  const studio = await prisma.studioAiSettings.findUnique({
    where: { userId },
    include: { imageProvider: true, imageModel: true },
  })
  const provider = studio?.imageProvider
  if (!provider || provider.userId !== userId || !provider.apiKeyEnc) return null
  const model = studio?.imageModel?.modelKey || provider.defaultModel
  if (!model) return null
  try {
    return { baseUrl: provider.baseUrl, model, apiKey: decryptSecret(provider.apiKeyEnc) }
  } catch {
    return null
  }
}
