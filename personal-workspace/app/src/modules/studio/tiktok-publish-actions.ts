"use server"

import { createHash } from "node:crypto"
import { getStudioUser } from "@/modules/studio/access"
import { enqueueJob } from "@/modules/studio/jobs"
import { buildTiktokCaption } from "@/modules/studio/philosophy/caption"
import { getOrCreatePhiloSnapshot } from "@/modules/studio/philosophy/snapshot"
import { TiktokCaptionSchema, type PhiloMeta } from "@/modules/studio/philosophy/script-schema"
import { prisma } from "@/server/db"

export type TikTokPublishIntentResult =
  | { ok: true; id: string; status: "queued"; jobId: string }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "INVALID_ACCOUNT" | "NOT_READY" | "STALE_RENDER" | "DUPLICATE" }

export type TikTokPublishMode = "draft" | "post"

async function queueTikTokPublish(userId: string, publishId: string, videoId: string, mode: TikTokPublishMode): Promise<{ jobId: string }> {
  const job = await enqueueJob(prisma, {
    userId,
    type: "tiktok_publish",
    videoId,
    payload: { publishId, mode },
  })
  // The worker may already have claimed the row; never move it back to queued.
  await prisma.studioTikTokPublish.updateMany({
    where: { id: publishId, status: { in: ["draft", "queued"] } },
    data: { jobId: job.id, status: "queued" },
  })
  return { jobId: job.id }
}

export async function createTikTokPublishIntent(input: { videoId: string; demoRenderId: string; accountId: string; mode: TikTokPublishMode }): Promise<TikTokPublishIntentResult> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!input?.videoId || !input.demoRenderId || !input.accountId) return { ok: false, code: "NOT_FOUND" }
  const [video, demo, account] = await Promise.all([
    prisma.studioVideo.findFirst({ where: { id: input.videoId, userId: user.id, pipeline: "philosophy" }, include: { scenes: { select: { quotes: true } } } }),
    prisma.studioDemoRender.findFirst({ where: { id: input.demoRenderId, videoId: input.videoId, userId: user.id, status: "completed" }, select: { id: true, snapshotId: true, filePath: true } }),
    prisma.studioTikTokAccount.findFirst({ where: { id: input.accountId, userId: user.id }, select: { id: true, sessionState: true } }),
  ])
  if (!video || !demo || !demo.filePath) return { ok: false, code: "NOT_READY" }
  if (!account || account.sessionState !== "ok") return { ok: false, code: "INVALID_ACCOUNT" }
  const current = await getOrCreatePhiloSnapshot(prisma, user.id, video.id)
  if (!current.ok || current.snapshot.id !== demo.snapshotId) return { ok: false, code: "STALE_RENDER" }
  const raw = video.philoMeta && typeof video.philoMeta === "object" ? video.philoMeta as unknown as PhiloMeta : null
  const parsed = TiktokCaptionSchema.safeParse(raw?.tiktok)
  if (!parsed.success) return { ok: false, code: "NOT_READY" }
  const hasUnverifiedQuote = video.scenes.some((scene) => Array.isArray(scene.quotes) && scene.quotes.some((quote) => typeof quote === "object" && quote !== null && (quote as { status?: unknown }).status !== "verified"))
  const caption = buildTiktokCaption(parsed.data, { hasUnverifiedQuote, language: video.language === "en" ? "en" : "vi" })
  const idempotencyKey = createHash("sha256").update([user.id, input.accountId, demo.id, demo.snapshotId, input.mode, caption].join("\n")).digest("hex")
  const existing = await prisma.studioTikTokPublish.findUnique({
    where: { idempotencyKey },
    select: { id: true, status: true, jobId: true, videoId: true },
  })
  if (existing) {
    const reopened = await prisma.studioTikTokPublish.updateMany({
      where: { id: existing.id, status: { in: ["draft", "failed", "cancelled"] } },
      data: { status: "draft", jobId: null, errorCode: null, errorMessage: null },
    })
    if (reopened.count === 1) {
      const queued = await queueTikTokPublish(user.id, existing.id, existing.videoId, input.mode)
      return { ok: true, id: existing.id, status: "queued", jobId: queued.jobId }
    }
    return { ok: false, code: "DUPLICATE" }
  }
  const publish = await prisma.studioTikTokPublish.create({ data: { userId: user.id, videoId: video.id, demoRenderId: demo.id, snapshotId: demo.snapshotId, accountId: account.id, captionSnapshot: caption, mode: "playwright", status: "draft", idempotencyKey }, select: { id: true } })
  const queued = await queueTikTokPublish(user.id, publish.id, video.id, input.mode)
  return { ok: true, id: publish.id, status: "queued", jobId: queued.jobId }
}
