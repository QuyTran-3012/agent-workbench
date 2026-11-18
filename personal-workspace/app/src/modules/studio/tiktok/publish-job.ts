import type { PrismaClient, StudioJob } from "@/generated/prisma/client"
import { tiktokProfileDir } from "@/modules/studio/storage"
import {
  runTikTokUploadAndCopyrightCheck,
  TikTokPublishScriptError,
} from "@/modules/studio/tiktok/publish-script"

type TikTokPublishJobContext = {
  db: PrismaClient
  job: StudioJob
  log(message: string): Promise<void>
  cancelled(): Promise<boolean>
}

function modeOf(job: StudioJob): "draft" | "post" {
  const payload = job.payload && typeof job.payload === "object"
    ? job.payload as { mode?: unknown }
    : {}
  return payload.mode === "post" ? "post" : "draft"
}

function publishIdOf(job: StudioJob): string {
  const payload = job.payload && typeof job.payload === "object"
    ? job.payload as { publishId?: unknown }
    : {}
  if (typeof payload.publishId !== "string" || !payload.publishId) {
    throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" })
  }
  return payload.publishId
}

function errorCodeOf(error: unknown): string {
  if (error instanceof TikTokPublishScriptError) return error.code
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") return error.code
  return "INTERNAL"
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : "TikTok publish failed"
}

export async function runTikTokPublishJob(ctx: TikTokPublishJobContext): Promise<Record<string, unknown>> {
  const publishId = publishIdOf(ctx.job)
  const mode = modeOf(ctx.job)
  const publish = await ctx.db.studioTikTokPublish.findFirst({
    where: { id: publishId, userId: ctx.job.userId },
    include: {
      account: { select: { id: true, sessionState: true } },
      demoRender: { select: { filePath: true, status: true } },
    },
  })
  if (!publish) throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" })
  if (!publish.demoRender.filePath || publish.demoRender.status !== "completed") {
    throw Object.assign(new Error("NOT_READY"), { code: "NOT_READY" })
  }
  if (publish.account.sessionState !== "ok") {
    throw Object.assign(new Error("INVALID_ACCOUNT"), { code: "INVALID_ACCOUNT" })
  }

  // Claim the row once: a requeued or duplicate job must never open the browser and post again.
  const claimed = await ctx.db.studioTikTokPublish.updateMany({
    where: { id: publish.id, status: { in: ["draft", "queued"] }, OR: [{ jobId: ctx.job.id }, { jobId: null }] },
    data: { status: "running", jobId: ctx.job.id, errorCode: null, errorMessage: null },
  })
  if (claimed.count !== 1) return { skipped: true, publishId: publish.id }

  try {
    if (await ctx.cancelled()) {
      await ctx.db.studioTikTokPublish.update({ where: { id: publish.id }, data: { status: "cancelled" } })
      return { cancelled: true, publishId: publish.id }
    }

    const result = await runTikTokUploadAndCopyrightCheck({
      profileDir: tiktokProfileDir(ctx.job.userId, publish.account.id),
      videoPath: publish.demoRender.filePath,
      caption: publish.captionSnapshot,
      mode,
      visible: true,
      shouldStop: () => ctx.cancelled(),
      onLog: (message) => ctx.log(message),
    })

    await ctx.db.studioTikTokPublish.update({
      where: { id: publish.id },
      data: { status: result.action === "posted" ? "posted" : "draft_saved", errorCode: null, errorMessage: null },
    })
    return { publishId: publish.id, ...result, status: result.action === "posted" ? "posted" : "draft_saved" }
  } catch (error) {
    const code = errorCodeOf(error)
    const message = errorMessageOf(error)
    const status = code === "CANCELLED" ? "cancelled" : "failed"
    await ctx.db.studioTikTokPublish.update({
      where: { id: publish.id },
      data: { status, errorCode: code, errorMessage: message },
    })
    if (status === "cancelled") return { cancelled: true, publishId: publish.id }
    throw error
  }
}
