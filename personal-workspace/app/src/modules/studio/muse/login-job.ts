import type { PrismaClient, StudioJob } from "@/generated/prisma/client"
import { museProfileDir } from "@/modules/studio/storage"
import { acquireProfileWithBackoff, releaseProfile } from "./lock"
import type { MuseBrowser } from "./types"

export type JobContext = {
  db: PrismaClient
  job: StudioJob | { id: string; userId: string; payload: unknown }
  log(msg: string): Promise<void>
  cancelled?: () => Promise<boolean>
}

export type MuseJobRunOptions = {
  acquireMaxWaitMs?: number
  baseDelayMs?: number
  sleep?: (ms: number) => Promise<void>
}

async function resolveMuseBrowserHidden(
  db: PrismaClient,
  userId: string
): Promise<boolean> {
  const settings = db.studioAiSettings?.findUnique
    ? await db.studioAiSettings.findUnique({
        where: { userId },
        select: { museBrowserHidden: true },
      })
    : null
  return settings?.museBrowserHidden ?? true
}

export async function runMuseLoginJob(
  ctx: JobContext,
  browser: MuseBrowser,
  options?: MuseJobRunOptions
): Promise<{ sessionState: "ok" | "expired"; cancelled?: boolean }> {
  const payload =
    typeof ctx.job.payload === "object" && ctx.job.payload !== null
      ? (ctx.job.payload as { accountId?: unknown })
      : null
  const accountId = payload?.accountId
  if (!accountId || typeof accountId !== "string") {
    throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" })
  }

  const account = await ctx.db.studioMuseAccount.findFirst({
    where: { id: accountId, userId: ctx.job.userId },
  })
  if (!account) {
    throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" })
  }

  const stopped = async () => (ctx.cancelled ? await ctx.cancelled() : false)

  const executionToken = (ctx.job as { executionToken?: string }).executionToken
  const acquired = await acquireProfileWithBackoff(ctx.db, accountId, ctx.job.id, {
    maxWaitMs: options?.acquireMaxWaitMs,
    baseDelayMs: options?.baseDelayMs,
    sleep: options?.sleep,
    shouldStop: stopped,
    attemptToken: executionToken,
  })
  if (!acquired) {
    throw Object.assign(new Error("PROFILE_BUSY"), { code: "PROFILE_BUSY" })
  }

  const fallbackState: "ok" | "expired" =
    account.sessionState === "ok" ? "ok" : "expired"

  try {
    if (await stopped()) {
      await ctx.log("Đã hủy đăng nhập Muse")
      return { sessionState: fallbackState, cancelled: true }
    }

    await ctx.log("Đang chờ đăng nhập trên máy chủ")
    const dir = museProfileDir(ctx.job.userId, accountId)
    await browser.login(dir, { maxMs: 600_000, shouldStop: stopped })

    if (await stopped()) {
      await ctx.log("Đã hủy đăng nhập Muse")
      return { sessionState: fallbackState, cancelled: true }
    }

    const hidden = await resolveMuseBrowserHidden(ctx.db, ctx.job.userId)
    const sessionState = await browser.check(dir, { hidden })

    if (await stopped()) {
      await ctx.log("Đã hủy đăng nhập Muse")
      return { sessionState: fallbackState, cancelled: true }
    }

    await ctx.db.studioMuseAccount.update({
      where: { id: accountId },
      data: {
        sessionState,
        checkedAt: new Date(),
      },
    })

    return { sessionState }
  } finally {
    await releaseProfile(
      ctx.db,
      accountId,
      ctx.job.id,
      (ctx.job as { executionToken?: string }).executionToken
    )
  }
}

export async function runMuseCheckJob(
  ctx: JobContext,
  browser: MuseBrowser,
  options?: MuseJobRunOptions
): Promise<{ sessionState: "ok" | "expired" }> {
  const payload =
    typeof ctx.job.payload === "object" && ctx.job.payload !== null
      ? (ctx.job.payload as { accountId?: unknown })
      : null
  const accountId = payload?.accountId
  if (!accountId || typeof accountId !== "string") {
    throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" })
  }

  const account = await ctx.db.studioMuseAccount.findFirst({
    where: { id: accountId, userId: ctx.job.userId },
  })
  if (!account) {
    throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" })
  }

  const stopped = async () => (ctx.cancelled ? await ctx.cancelled() : false)

  const executionToken = (ctx.job as { executionToken?: string }).executionToken
  const acquired = await acquireProfileWithBackoff(ctx.db, accountId, ctx.job.id, {
    maxWaitMs: options?.acquireMaxWaitMs,
    baseDelayMs: options?.baseDelayMs,
    sleep: options?.sleep,
    shouldStop: stopped,
    attemptToken: executionToken,
  })
  if (!acquired) {
    throw Object.assign(new Error("PROFILE_BUSY"), { code: "PROFILE_BUSY" })
  }

  try {
    const hidden = await resolveMuseBrowserHidden(ctx.db, ctx.job.userId)
    await ctx.log(
      hidden
        ? "Đang kiểm tra phiên Muse (Chrome chạy ngầm)"
        : "Đang kiểm tra phiên Muse (mở cửa sổ Chrome)"
    )
    const dir = museProfileDir(ctx.job.userId, accountId)
    const sessionState = await browser.check(dir, { hidden })

    if (await stopped()) {
      await ctx.log("Đã hủy kiểm tra Muse")
      return { sessionState }
    }

    await ctx.db.studioMuseAccount.update({
      where: { id: accountId },
      data: {
        sessionState,
        checkedAt: new Date(),
      },
    })

    return { sessionState }
  } finally {
    await releaseProfile(
      ctx.db,
      accountId,
      ctx.job.id,
      (ctx.job as { executionToken?: string }).executionToken
    )
  }
}
