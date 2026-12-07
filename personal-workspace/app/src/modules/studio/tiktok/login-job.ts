import { randomUUID } from "node:crypto"
import { chromium, type BrowserContext } from "playwright-core"
import type { PrismaClient, StudioJob } from "@/generated/prisma/client"
import { tiktokProfileDir } from "@/modules/studio/storage"

type TikTokJobContext = {
  db: PrismaClient
  job: StudioJob
  log(msg: string): Promise<void>
  cancelled(): Promise<boolean>
}

type SessionState = "ok" | "expired" | "challenge"

const LOGIN_URL = "https://www.tiktok.com/login"
const HOME_URL = "https://www.tiktok.com/"
const AUTHENTICATED_NAV_SELECTOR = 'button[data-e2e="nav-search"]'

function isBrowserClosedError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /target page, context or browser has been closed|target closed|browser has been closed|context has been closed/i.test(message)
}

function cancelledError(): Error & { code: "CANCELLED" } {
  return Object.assign(new Error("CANCELLED"), { code: "CANCELLED" as const })
}

function accountIdOf(job: StudioJob): string {
  const payload = job.payload && typeof job.payload === "object" ? job.payload as { accountId?: unknown } : {}
  if (typeof payload.accountId !== "string" || !payload.accountId) throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" })
  return payload.accountId
}

async function acquire(db: PrismaClient, accountId: string, job: StudioJob): Promise<string> {
  const token = randomUUID()
  const res = await db.studioTikTokAccount.updateMany({
    where: {
      id: accountId,
      userId: job.userId,
      OR: [{ lockedByJobId: null }, { lockedAt: { lt: new Date(Date.now() - 30 * 60_000) } }],
    },
    data: { lockedByJobId: job.id, lockedByAttemptToken: token, lockedAt: new Date() },
  })
  if (res.count !== 1) throw Object.assign(new Error("PROFILE_BUSY"), { code: "PROFILE_BUSY" })
  return token
}

async function release(db: PrismaClient, accountId: string, jobId: string, token: string) {
  await db.studioTikTokAccount.updateMany({ where: { id: accountId, lockedByJobId: jobId, lockedByAttemptToken: token }, data: { lockedByJobId: null, lockedByAttemptToken: null, lockedAt: null } })
}

async function launch(profileDir: string, visible: boolean): Promise<BrowserContext> {
  return chromium.launchPersistentContext(profileDir, {
    channel: "chrome",
    headless: false,
    locale: "vi-VN",
    viewport: { width: 1280, height: 800 },
    args: ["--lang=vi-VN", "--no-first-run", "--disable-session-crashed-bubble", "--hide-crash-restore-bubble", ...(visible ? ["--window-position=80,60"] : ["--window-position=-32000,-32000"])],
  })
}

/** Max wait for the logged-in nav to render: a one-shot check needs patience, the login poll retries anyway. */
const NAV_WAIT_CHECK_MS = 20_000
const NAV_WAIT_POLL_MS = 5_000

async function detect(context: BrowserContext, navigate = true, navWaitMs = NAV_WAIT_POLL_MS): Promise<SessionState> {
  const page = context.pages()[0] ?? await context.newPage()
  if (navigate) await page.goto(HOME_URL, { waitUntil: "domcontentloaded", timeout: 45_000 }).catch(() => {})
  const authenticatedNav = page.locator(AUTHENTICATED_NAV_SELECTOR).first()
  // Wait for the SPA to render instead of a fixed sleep; a slow network no longer reads as "expired".
  try {
    await authenticatedNav.waitFor({ state: "visible", timeout: navWaitMs })
    return "ok"
  } catch (error) {
    if (isBrowserClosedError(error)) throw error
  }
  const text = (await page.locator("body").innerText().catch(() => "")).toLowerCase()
  // Challenge first: a CAPTCHA on /login must hand off to the user, not read as expired.
  if (/captcha|security check|verify|2-step verification/.test(text)) return "challenge"
  return "expired" // no logged-in nav: never unlock publishing on an unknown page
}

export async function runTikTokLoginJob(ctx: TikTokJobContext): Promise<{ sessionState: SessionState }> {
  const accountId = accountIdOf(ctx.job)
  const account = await ctx.db.studioTikTokAccount.findFirst({ where: { id: accountId, userId: ctx.job.userId } })
  if (!account) throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" })
  const token = await acquire(ctx.db, accountId, ctx.job)
  let context: BrowserContext | null = null
  try {
    await ctx.log("Đang mở Chrome TikTok để bạn đăng nhập")
    context = await launch(tiktokProfileDir(ctx.job.userId, accountId), true)
    const page = context.pages()[0] ?? await context.newPage()
    await page.goto(LOGIN_URL, { waitUntil: "domcontentloaded", timeout: 45_000 }).catch(() => {})
    const deadline = Date.now() + 10 * 60_000
    let state: SessionState = "expired"
    while (Date.now() < deadline && !(await ctx.cancelled())) {
      try {
        state = await detect(context, false)
      } catch (error) {
        if (!isBrowserClosedError(error)) throw error
        await ctx.log("Đã đóng Chrome TikTok; đã hủy tác vụ đăng nhập")
        throw cancelledError()
      }
      if (state === "ok") break
      await new Promise((resolve) => setTimeout(resolve, 2_000))
    }
    await ctx.db.studioTikTokAccount.update({ where: { id: accountId }, data: { sessionState: state, checkedAt: new Date(), lastErrorCode: state === "ok" ? null : state.toUpperCase() } })
    return { sessionState: state }
  } finally {
    await context?.close().catch(() => {})
    await release(ctx.db, accountId, ctx.job.id, token)
  }
}

export async function runTikTokCheckJob(ctx: TikTokJobContext): Promise<{ sessionState: SessionState }> {
  const accountId = accountIdOf(ctx.job)
  const account = await ctx.db.studioTikTokAccount.findFirst({ where: { id: accountId, userId: ctx.job.userId } })
  if (!account) throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" })
  const token = await acquire(ctx.db, accountId, ctx.job)
  let context: BrowserContext | null = null
  try {
    context = await launch(tiktokProfileDir(ctx.job.userId, accountId), false)
    let state: SessionState
    try {
      state = await detect(context, true, NAV_WAIT_CHECK_MS)
    } catch (error) {
      if (!isBrowserClosedError(error)) throw error
      await ctx.log("Chrome TikTok đã đóng; đã hủy tác vụ kiểm tra")
      throw cancelledError()
    }
    await ctx.db.studioTikTokAccount.update({ where: { id: accountId }, data: { sessionState: state, checkedAt: new Date(), lastErrorCode: state === "ok" ? null : state.toUpperCase() } })
    return { sessionState: state }
  } finally {
    await context?.close().catch(() => {})
    await release(ctx.db, accountId, ctx.job.id, token)
  }
}
