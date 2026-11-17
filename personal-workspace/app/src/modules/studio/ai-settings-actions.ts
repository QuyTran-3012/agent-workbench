"use server"

import { revalidatePath } from "next/cache"

import { getSelectedScriptwriterAi } from "@/modules/api-keys/api-keys-repo"
import { getStudioUser } from "@/modules/studio/access"
import { DEFAULT_AI_SETTINGS } from "@/modules/studio/ai-settings"
import {
  enqueueJob,
  getJobStatus,
} from "@/modules/studio/jobs"
import { prisma } from "@/server/db"

export type SaveAiSettingsInput = {
  baseUrl?: string
  model?: string
  apiKey?: string
  defaultLanguage?: string
  clipTimeoutSec?: number
  museBrowserHidden?: boolean
  selectedProviderId?: string | null
  selectedModelId?: string | null
}

export type SaveAiSettingsResult =
  | { ok: true }
  | { ok: false; code: "FORBIDDEN" | "INVALID" }

export async function saveAiSettings(
  input: SaveAiSettingsInput
): Promise<SaveAiSettingsResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (!input || typeof input !== "object") {
    return { ok: false, code: "INVALID" }
  }

  let normalizedBaseUrl: string | undefined
  if (input.baseUrl !== undefined) {
    if (typeof input.baseUrl !== "string") {
      return { ok: false, code: "INVALID" }
    }
    const trimmedUrl = input.baseUrl.trim()
    if (!trimmedUrl) {
      return { ok: false, code: "INVALID" }
    }
    let parsedUrl: URL
    try {
      parsedUrl = new URL(trimmedUrl)
    } catch {
      return { ok: false, code: "INVALID" }
    }
    if (parsedUrl.username || parsedUrl.password) {
      return { ok: false, code: "INVALID" }
    }
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      return { ok: false, code: "INVALID" }
    }
    normalizedBaseUrl = trimmedUrl.replace(/\/+$/, "")
  }

  let trimmedModel: string | undefined
  if (input.model !== undefined) {
    if (typeof input.model !== "string") {
      return { ok: false, code: "INVALID" }
    }
    trimmedModel = input.model.trim()
    if (trimmedModel.length < 1 || trimmedModel.length > 120) {
      return { ok: false, code: "INVALID" }
    }
  }

  if (
    input.defaultLanguage !== undefined &&
    input.defaultLanguage !== "vi" &&
    input.defaultLanguage !== "en"
  ) {
    return { ok: false, code: "INVALID" }
  }

  if (
    input.clipTimeoutSec !== undefined &&
    !isValidClipTimeout(input.clipTimeoutSec)
  ) {
    return { ok: false, code: "INVALID" }
  }

  if (
    input.museBrowserHidden !== undefined &&
    typeof input.museBrowserHidden !== "boolean"
  ) {
    return { ok: false, code: "INVALID" }
  }

  const updateFields: {
    baseUrl?: string
    model?: string
    defaultLanguage?: string
    clipTimeoutSec?: number
    museBrowserHidden?: boolean
    selectedProviderId?: string | null
    selectedModelId?: string | null
  } = {}

  if (normalizedBaseUrl) updateFields.baseUrl = normalizedBaseUrl
  if (trimmedModel) updateFields.model = trimmedModel
  if (input.defaultLanguage) updateFields.defaultLanguage = input.defaultLanguage
  if (input.clipTimeoutSec !== undefined) updateFields.clipTimeoutSec = input.clipTimeoutSec
  if (input.museBrowserHidden !== undefined) updateFields.museBrowserHidden = input.museBrowserHidden
  if (input.selectedProviderId !== undefined) {
    updateFields.selectedProviderId = input.selectedProviderId
    updateFields.selectedModelId = input.selectedModelId ?? null
  }

  await prisma.studioAiSettings.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      baseUrl: normalizedBaseUrl || "https://api.openai.com/v1",
      model: trimmedModel || "gpt-5",
      defaultLanguage: input.defaultLanguage || "vi",
      clipTimeoutSec: input.clipTimeoutSec ?? 180,
      museBrowserHidden: input.museBrowserHidden ?? true,
      selectedProviderId: input.selectedProviderId ?? null,
      selectedModelId: input.selectedModelId ?? null,
    },
    update: updateFields,
  })

  revalidatePath("/youtube/settings")
  return { ok: true }
}

function isValidClipTimeout(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 60 &&
    value <= 900
  )
}

/** Lưu cài đặt Muse (thời gian chờ tối đa mỗi clip & chế độ ẩn/hiện Chrome). */
export async function saveMuseSettings(input: {
  clipTimeoutSec: number
  museBrowserHidden?: boolean
}): Promise<SaveAiSettingsResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }
  if (!input || !isValidClipTimeout(input.clipTimeoutSec)) {
    return { ok: false, code: "INVALID" }
  }
  if (
    input.museBrowserHidden !== undefined &&
    typeof input.museBrowserHidden !== "boolean"
  ) {
    return { ok: false, code: "INVALID" }
  }

  const hiddenField =
    input.museBrowserHidden !== undefined
      ? { museBrowserHidden: input.museBrowserHidden }
      : {}

  await prisma.studioAiSettings.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      baseUrl: DEFAULT_AI_SETTINGS.baseUrl,
      model: DEFAULT_AI_SETTINGS.model,
      clipTimeoutSec: input.clipTimeoutSec,
      ...hiddenField,
    },
    update: {
      clipTimeoutSec: input.clipTimeoutSec,
      ...hiddenField,
    },
  })

  revalidatePath("/youtube/settings")
  return { ok: true }
}

export type CheckAiConnectionResult =
  | {
      ok: true
      jobId: string
      status: "succeeded" | "failed" | "queued" | "running"
      result: { modelFound: boolean; models: number } | null
      error: string | null
    }
  | { ok: false; code: "FORBIDDEN" | "NO_AI_KEY" | "INVALID" }

export async function checkAiConnection(
  draft?: SaveAiSettingsInput
): Promise<CheckAiConnectionResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (draft) {
    const saved = await saveAiSettings(draft)
    if (!saved.ok) {
      return saved
    }
  }

  const selection = await getSelectedScriptwriterAi(user.id)

  if (!selection?.provider.hasKey) {
    return { ok: false, code: "NO_AI_KEY" }
  }

  const { id } = await enqueueJob(prisma, {
    userId: user.id,
    type: "ai_check",
  })

  const job = await getJobStatus(prisma, user.id, id)

  return {
    ok: true,
    jobId: id,
    status: (job?.status as "succeeded" | "failed" | "queued" | "running") ?? "queued",
    result: (job?.result as { modelFound: boolean; models: number } | null) ?? null,
    error: job?.error ?? null,
  }
}

export type PollAiCheckJobResult =
  | { ok: true; status: string; error: string | null; result: unknown }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" }

export async function startHelloTest(): Promise<{ ok: true; jobId: string } | { ok: false; code: string }> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  try {
    const job = await enqueueJob(prisma, { userId: user.id, type: "ai_check", payload: { helloTest: true } })
    return { ok: true, jobId: job.id }
  } catch {
    return { ok: false, code: "QUEUE_UNAVAILABLE" }
  }
}

export async function pollAiCheckJob(
  jobId: string
): Promise<PollAiCheckJobResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  const job = await getJobStatus(prisma, user.id, jobId)
  if (!job) {
    return { ok: false, code: "NOT_FOUND" }
  }

  return {
    ok: true,
    status: job.status,
    error: job.error,
    result: job.result,
  }
}

export const getAiCheckJobStatus = pollAiCheckJob

