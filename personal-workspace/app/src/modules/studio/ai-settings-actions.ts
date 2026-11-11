"use server"

import { revalidatePath } from "next/cache"

import { getStudioUser } from "@/modules/studio/access"
import { DEFAULT_AI_SETTINGS } from "@/modules/studio/ai-settings"
import {
  appendLog,
  enqueueJob,
  finishJob,
  getJobStatus,
} from "@/modules/studio/jobs"
import { runAiCheckJob } from "@/modules/studio/script-job"
import { encryptSecret, last4 } from "@/modules/studio/secret"
import { prisma } from "@/server/db"

export type SaveAiSettingsInput = {
  baseUrl: string
  model: string
  apiKey?: string
  // Kept optional for old callers; the AI form no longer sends them.
  defaultLanguage?: string
  clipTimeoutSec?: number
  museBrowserHidden?: boolean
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

  const isHttps = parsedUrl.protocol === "https:"
  const isLocalHttp =
    parsedUrl.protocol === "http:" &&
    (parsedUrl.hostname === "localhost" || parsedUrl.hostname === "127.0.0.1")

  if (!isHttps && !isLocalHttp) {
    return { ok: false, code: "INVALID" }
  }

  const normalizedBaseUrl = trimmedUrl.replace(/\/+$/, "")

  if (typeof input.model !== "string") {
    return { ok: false, code: "INVALID" }
  }
  const trimmedModel = input.model.trim()
  if (trimmedModel.length < 1 || trimmedModel.length > 120) {
    return { ok: false, code: "INVALID" }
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

  if (input.apiKey !== undefined && typeof input.apiKey !== "string") {
    return { ok: false, code: "INVALID" }
  }

  const optionalFields = {
    ...(input.defaultLanguage !== undefined
      ? { defaultLanguage: input.defaultLanguage }
      : {}),
    ...(input.clipTimeoutSec !== undefined
      ? { clipTimeoutSec: input.clipTimeoutSec }
      : {}),
    ...(input.museBrowserHidden !== undefined
      ? { museBrowserHidden: input.museBrowserHidden }
      : {}),
  }

  const rawKey = input.apiKey?.trim() ?? ""
  if (rawKey.length > 500) {
    return { ok: false, code: "INVALID" }
  }

  if (rawKey !== "") {
    const apiKeyEnc = encryptSecret(rawKey)
    const apiKeyLast4 = last4(rawKey)

    await prisma.studioAiSettings.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        baseUrl: normalizedBaseUrl,
        model: trimmedModel,
        ...optionalFields,
        apiKeyEnc,
        apiKeyLast4,
      },
      update: {
        baseUrl: normalizedBaseUrl,
        model: trimmedModel,
        ...optionalFields,
        apiKeyEnc,
        apiKeyLast4,
      },
    })
  } else {
    await prisma.studioAiSettings.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        baseUrl: normalizedBaseUrl,
        model: trimmedModel,
        ...optionalFields,
      },
      update: {
        baseUrl: normalizedBaseUrl,
        model: trimmedModel,
        ...optionalFields,
      },
    })
  }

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

async function executeAiCheckJob(
  userId: string,
  jobId: string
): Promise<{
  status: "succeeded" | "failed"
  result: { modelFound: boolean; models: number } | null
  error: string | null
}> {
  const now = new Date()
  await prisma.studioJob.updateMany({
    where: { id: jobId, userId, status: "queued" },
    data: {
      status: "running",
      attempts: { increment: 1 },
      startedAt: now,
      heartbeatAt: now,
    },
  })

  try {
    const result = await runAiCheckJob({
      db: prisma,
      job: { id: jobId, userId, videoId: null },
      log: (msg: string) => appendLog(prisma, jobId, msg),
      cancelled: async () => false,
    })

    await finishJob(prisma, jobId, {
      status: "succeeded",
      result,
    })

    return {
      status: "succeeded",
      result,
      error: null,
    }
  } catch (err: unknown) {
    const errorCode =
      err &&
      typeof err === "object" &&
      "code" in err &&
      typeof (err as { code: unknown }).code === "string"
        ? (err as { code: string }).code
        : "INTERNAL"

    await finishJob(prisma, jobId, {
      status: "failed",
      error: errorCode,
    })

    return {
      status: "failed",
      result: null,
      error: errorCode,
    }
  }
}

export type CheckAiConnectionResult =
  | {
      ok: true
      jobId: string
      status: "succeeded" | "failed"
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

  const settings = await prisma.studioAiSettings.findUnique({
    where: { userId: user.id },
    select: { apiKeyEnc: true },
  })

  if (!settings || !settings.apiKeyEnc) {
    return { ok: false, code: "NO_AI_KEY" }
  }

  const { id } = await enqueueJob(prisma, {
    userId: user.id,
    type: "ai_check",
  })

  const outcome = await executeAiCheckJob(user.id, id)

  return {
    ok: true,
    jobId: id,
    status: outcome.status,
    result: outcome.result,
    error: outcome.error,
  }
}

export type PollAiCheckJobResult =
  | { ok: true; status: string; error: string | null; result: unknown }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" }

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

  if (job.status === "queued") {
    const outcome = await executeAiCheckJob(user.id, jobId)
    return {
      ok: true,
      status: outcome.status,
      error: outcome.error,
      result: outcome.result,
    }
  }

  return {
    ok: true,
    status: job.status,
    error: job.error,
    result: job.result,
  }
}

export const getAiCheckJobStatus = pollAiCheckJob

