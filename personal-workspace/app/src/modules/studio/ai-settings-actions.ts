"use server"

import { revalidatePath } from "next/cache"

import { getStudioUser } from "@/modules/studio/access"
import { enqueueJob, getJobStatus } from "@/modules/studio/jobs"
import { encryptSecret, last4 } from "@/modules/studio/secret"
import { prisma } from "@/server/db"

export type SaveAiSettingsInput = {
  baseUrl: string
  model: string
  apiKey?: string
  defaultLanguage: string
  clipTimeoutSec: number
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

  if (input.defaultLanguage !== "vi" && input.defaultLanguage !== "en") {
    return { ok: false, code: "INVALID" }
  }

  if (
    typeof input.clipTimeoutSec !== "number" ||
    !Number.isInteger(input.clipTimeoutSec) ||
    input.clipTimeoutSec < 60 ||
    input.clipTimeoutSec > 900
  ) {
    return { ok: false, code: "INVALID" }
  }

  if (input.apiKey !== undefined && typeof input.apiKey !== "string") {
    return { ok: false, code: "INVALID" }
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
        defaultLanguage: input.defaultLanguage,
        clipTimeoutSec: input.clipTimeoutSec,
        apiKeyEnc,
        apiKeyLast4,
      },
      update: {
        baseUrl: normalizedBaseUrl,
        model: trimmedModel,
        defaultLanguage: input.defaultLanguage,
        clipTimeoutSec: input.clipTimeoutSec,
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
        defaultLanguage: input.defaultLanguage,
        clipTimeoutSec: input.clipTimeoutSec,
      },
      update: {
        baseUrl: normalizedBaseUrl,
        model: trimmedModel,
        defaultLanguage: input.defaultLanguage,
        clipTimeoutSec: input.clipTimeoutSec,
      },
    })
  }

  revalidatePath("/youtube/settings")
  return { ok: true }
}

export type CheckAiConnectionResult =
  | { ok: true; jobId: string }
  | { ok: false; code: "FORBIDDEN" | "NO_AI_KEY" }

export async function checkAiConnection(): Promise<CheckAiConnectionResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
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

  return { ok: true, jobId: id }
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

  return {
    ok: true,
    status: job.status,
    error: job.error,
    result: job.result,
  }
}

export const getAiCheckJobStatus = pollAiCheckJob

