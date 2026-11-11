import { chromium, type BrowserContext, type Locator, type Page } from "playwright-core"
import {
  CHAT_UI_JS,
  CONFIRM_TEXT,
  LOADING_JS,
  LOGIN_PANE_JS,
  MARK_JS,
  NEW_VIDEO_JS,
  PLUS,
  PREFIX,
  QUICK_JS,
  REPLY_JS,
  ROW,
  SEND_FAILED_JS,
  SWITCHER,
} from "./page-scripts"
import {
  type GenerateResult,
  type MuseBrowser,
  MuseError,
  type MuseSession,
} from "./types"

const HIDDEN_CHROME_ARGS = [
  "--window-size=1280,800",
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
  "--disable-background-timer-throttling",
]

// User-Agent Chrome desktop chuẩn thay cho "HeadlessChrome/..." mặc định khi chạy ẩn.
const HIDDEN_CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36"

// Đặt tọa độ & kích thước rõ ràng trên màn hình chính khi mở cửa sổ hiện:
// Chrome ghi đè window_placement (-32000,-32000 hoặc sát mép màn hình) vào
// Default/Preferences sau các lần chạy ẩn trước đây, nên mở không kèm vị trí sẽ kẹt ngoài mép.
const VISIBLE_CHROME_ARGS = [
  "--window-position=80,60",
  "--window-size=1200,800",
]

function buildLaunchOptions(hidden: boolean) {
  return {
    channel: "chrome" as const,
    headless: hidden,
    acceptDownloads: true,
    viewport: hidden ? { width: 1280, height: 800 } : null,
    args: hidden ? [...HIDDEN_CHROME_ARGS] : [...VISIBLE_CHROME_ARGS],
    ...(hidden ? { userAgent: HIDDEN_CHROME_UA } : {}),
  }
}

async function launchMuseContext(
  profileDir: string,
  hidden: boolean
): Promise<BrowserContext> {
  const options = buildLaunchOptions(hidden)
  for (let attempt = 0; ; attempt++) {
    try {
      return await chromium.launchPersistentContext(profileDir, options)
    } catch (err) {
      // Chrome trên Windows đôi khi chưa nhả SingletonLock ngay khi vừa đóng cửa sổ login.
      if (attempt >= 2) throw err
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }
}

function compilePageFunction(fn: unknown): unknown {
  if (
    typeof fn === "string" &&
    (fn.includes("=>") || fn.trimStart().startsWith("function"))
  ) {
    return eval(`(${fn})`)
  }
  return fn
}

export function patchPage(page: Page): void {
  const origEvaluate = page.evaluate.bind(page)
  page.evaluate = (<R, Arg>(
    pageFunction: Parameters<typeof origEvaluate>[0],
    arg?: Arg
  ): Promise<R> => {
    return (origEvaluate as (fn: unknown, a?: unknown) => Promise<R>)(
      compilePageFunction(pageFunction),
      arg
    )
  }) as typeof page.evaluate

  if (typeof page.waitForFunction === "function") {
    const origWaitForFunction = page.waitForFunction.bind(page)
    page.waitForFunction = ((
      pageFunction: Parameters<typeof origWaitForFunction>[0],
      arg?: unknown,
      options?: Parameters<typeof origWaitForFunction>[2]
    ) => {
      return origWaitForFunction(
        compilePageFunction(pageFunction) as Parameters<
          typeof origWaitForFunction
        >[0],
        arg,
        options
      )
    }) as typeof page.waitForFunction
  }
}

async function pause(page: Page, lo = 1.0, hi = 2.5): Promise<void> {
  const waitMs = (Math.random() * (hi - lo) + lo) * 1000
  await page.waitForTimeout(waitMs)
}

async function humanClick(page: Page, loc: Locator): Promise<void> {
  await loc.hover()
  await pause(page, 0.4, 1.2)
  await loc.click()
  await pause(page)
}

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  return (
    err.name === "TimeoutError" || err.message.toLowerCase().includes("timeout")
  )
}

export async function keepChatPanel(page: Page): Promise<boolean> {
  try {
    await page.waitForFunction(CHAT_UI_JS, undefined, { timeout: 60_000 })
  } catch (err) {
    if (isTimeoutError(err)) {
      throw new MuseError(
        "SESSION_EXPIRED",
        "Không thấy giao diện chat sau 60 s"
      )
    }
    throw err
  }
  const plus = page.locator(PLUS).first()
  if (await plus.isVisible()) {
    return false
  }
  await humanClick(page, page.locator(SWITCHER).first())
  await plus.waitFor({ timeout: 10_000 })
  await humanClick(
    page,
    page.locator('[data-testid="hatch-side-chats-options"]').first()
  )
  const items = page.getByRole("menuitemcheckbox")
  await items.first().waitFor({ timeout: 10_000 })
  const named = items.filter({ hasText: /keep chat panel/i })
  const count = await named.count()
  const item = count > 0 ? named.first() : items.first()
  if ((await item.getAttribute("aria-checked")) !== "true") {
    await humanClick(page, item)
  }
  if (await items.first().isVisible()) {
    await page.keyboard.press("Escape")
    await pause(page)
  }
  return true
}

async function threadMenu(
  page: Page,
  row: Locator,
  action: string
): Promise<void> {
  await row.hover()
  await pause(page, 0.4, 1.0)
  await row.click({ button: "right" })
  await pause(page, 0.6, 1.2)
  await humanClick(
    page,
    page
      .locator(
        `[role="menu"] [data-pel-click="chat_thread_${action}_open"], [role="menu"] [data-pel-click="chat_thread_${action}_click"]`
      )
      .first()
  )
}

export async function ensureName(page: Page, name: string): Promise<boolean> {
  const row = page.locator(`${ROW}[aria-current="page"]`).first()
  if ((await row.count()) === 0) {
    return false
  }
  const title = await row.locator("span[title]").first().getAttribute("title")
  if (title === name) {
    return true
  }
  await threadMenu(page, row, "rename")
  const box = page.locator('[data-testid="hatch-thread-rename-input"]')
  await box.fill(name)
  await pause(page, 0.4, 1.0)
  await box.press("Enter")
  await pause(page)
  return true
}

async function newChat(page: Page): Promise<void> {
  try {
    await page.waitForFunction(CHAT_UI_JS, undefined, { timeout: 30_000 })
  } catch {
    throw new MuseError("SESSION_EXPIRED", "Không thấy giao diện chat sau 30 s")
  }
  const plus = page.locator(PLUS).first()
  if (!(await plus.isVisible())) {
    await humanClick(page, page.locator(SWITCHER).first())
  }
  const section = page
    .locator(`section:has(${PLUS}) h3 button[aria-expanded]`)
    .first()
  if (
    (await section.count()) > 0 &&
    (await section.getAttribute("aria-expanded")) === "false"
  ) {
    await humanClick(page, section)
    const handle = await section.elementHandle()
    if (handle) {
      await page.waitForFunction(
        (b) => b?.getAttribute("aria-expanded") === "true",
        handle,
        { timeout: 10_000 }
      )
    }
  }
  await humanClick(page, plus)
  await page.waitForURL("**/thread/new", { timeout: 15_000 })
  await page.waitForFunction(
    "() => !document.querySelector('.hatch-chat-groupable-bubble')",
    undefined,
    { timeout: 15_000 }
  )
}

async function generateVideo(
  context: BrowserContext,
  page: Page,
  input: {
    prompt: string
    images: string[]
    delayMs: [number, number]
    timeoutMs: number
    chatName?: string
    onLog?: (msg: string) => Promise<void> | void
  }
): Promise<GenerateResult> {
  const box = page.getByRole("textbox").last()
  await box.waitFor({ timeout: 60_000 })

  if (input.images && input.images.length > 0) {
    await page.locator("input[type=file]").first().setInputFiles(input.images)
  }

  const [minDelay, maxDelay] = input.delayMs
  const delay = minDelay + Math.random() * (maxDelay - minDelay)
  await page.waitForTimeout(delay)

  await humanClick(page, box)
  await box.fill(input.prompt)
  await pause(page)
  await box.press("Enter")

  const boxHandle = await box.elementHandle()
  try {
    await page.waitForFunction(
      (b) =>
        !b?.textContent?.trim() &&
        !(b as HTMLInputElement | HTMLTextAreaElement)?.value,
      boxHandle,
      { timeout: 30_000 }
    )
  } catch {
    throw new MuseError(
      "NOT_SENT",
      "Muse chưa gửi tin: chữ vẫn nằm trong ô nhập sau khi bấm Enter"
    )
  }

  const promptPrefix = input.prompt.slice(0, PREFIX)
  await page.waitForFunction(MARK_JS, promptPrefix, { timeout: 30_000 })

  const startTime = Date.now()
  let src: string | null = null
  let seenReply = ""
  let wasLoading = false
  let idleSince: number | null = null
  let confirmed = false
  let nameCheckPending = Boolean(input.chatName)

  while (!src && Date.now() - startTime <= input.timeoutMs) {
    await page.waitForTimeout(5000)

    await page.evaluate(MARK_JS, promptPrefix)

    if (nameCheckPending && input.chatName && Date.now() - startTime > 20_000) {
      const renamed = await ensureName(page, input.chatName)
      if (renamed) {
        nameCheckPending = false
      }
    }

    const reply = ((await page.evaluate(REPLY_JS)) as string) ?? ""
    const loading = (await page.evaluate(LOADING_JS)) as boolean
    if (loading !== wasLoading) {
      await input.onLog?.(
        loading ? "Muse đang xử lý..." : "Muse hết loading, kiểm tra video"
      )
      wasLoading = loading
      idleSince = loading ? null : Date.now()
    }
    if (reply && reply !== seenReply) {
      const delta = reply.startsWith(seenReply)
        ? reply.slice(seenReply.length)
        : reply
      const cleanDelta = delta.replace(/^\s*\|\s*/, "").trim()
      if (cleanDelta) {
        await input.onLog?.(`Muse: ${cleanDelta}`)
      }
      seenReply = reply
    }

    if (!loading) {
      src = (await page.evaluate(NEW_VIDEO_JS)) as string | null
    }

    if (!src && !loading && !confirmed) {
      const opts = (await page.evaluate(QUICK_JS)) as string[]
      if (opts && opts.length > 0) {
        await input.onLog?.(
          `Muse hỏi lại (${opts.join(" / ")}), gửi: "${CONFIRM_TEXT}"`
        )
        await humanClick(page, box)
        await box.fill(CONFIRM_TEXT)
        await pause(page)
        await box.press("Enter")
        confirmed = true
        idleSince = Date.now()
        continue
      }
    }

    if (!src && idleSince && Date.now() - idleSince > 90_000) {
      return { kind: "no_video" }
    }

    if (!src && (await page.evaluate(SEND_FAILED_JS))) {
      throw new MuseError(
        "DELIVERY_NOT_CONFIRMED",
        "Muse báo 'Delivery not confirmed'"
      )
    }
  }

  if (!src) {
    return { kind: "no_video" }
  }

  if (nameCheckPending && input.chatName) {
    await ensureName(page, input.chatName)
  }

  const dims = await page.evaluate(() => {
    const a = document.querySelector("[data-muse-anchor]")
    if (!a) return null
    const v = [...document.querySelectorAll("video")].find(
      (vid) =>
        Boolean(
          a.compareDocumentPosition(vid) & Node.DOCUMENT_POSITION_FOLLOWING
        ) &&
        Boolean(vid.currentSrc || vid.src) &&
        Math.max(vid.videoWidth, vid.videoHeight) >= 640
    )
    return v ? { width: v.videoWidth, height: v.videoHeight } : null
  })

  const width = dims?.width ?? 0
  const height = dims?.height ?? 0

  let bytes: Buffer
  if (src.startsWith("blob:")) {
    const b64 = await page.evaluate(async (source: string) => {
      const resp = await fetch(source)
      const buf = await resp.arrayBuffer()
      let s = ""
      const b = new Uint8Array(buf)
      for (let i = 0; i < b.length; i += 0x8000) {
        s += String.fromCharCode(...b.subarray(i, i + 0x8000))
      }
      return btoa(s)
    }, src)
    bytes = Buffer.from(b64, "base64")
  } else {
    const resp = await context.request.get(src)
    if (!resp.ok()) {
      throw new Error(`Tải video lỗi HTTP ${resp.status()}: ${src}`)
    }
    bytes = await resp.body()
  }

  return {
    kind: "video",
    bytes,
    width,
    height,
    genMs: Date.now() - startTime,
  }
}

async function detectLoginPaneQuickly(
  page: Page,
  stopSignal: { aborted: boolean; wake: (() => void) | null }
): Promise<"expired" | "stopped"> {
  let seenAt: number | null = null
  while (!stopSignal.aborted) {
    try {
      const onLogin = Boolean(await page.evaluate(LOGIN_PANE_JS))
      if (onLogin) {
        if (seenAt === null) {
          seenAt = Date.now()
        } else if (Date.now() - seenAt >= 2_500) {
          return "expired"
        }
      } else {
        seenAt = null
      }
    } catch {
      // Trang có thể đang điều hướng hoặc đóng.
    }
    if (stopSignal.aborted) break
    await new Promise<void>((resolve) => {
      if (stopSignal.aborted) {
        resolve()
        return
      }
      const timer = setTimeout(() => {
        stopSignal.wake = null
        resolve()
      }, 500)
      stopSignal.wake = () => {
        stopSignal.wake = null
        clearTimeout(timer)
        resolve()
      }
    })
  }
  return "stopped"
}

export const playwrightMuse: MuseBrowser = {
  async open(
    profileDir: string,
    opts: { hidden: boolean }
  ): Promise<MuseSession> {
    const context = await launchMuseContext(profileDir, opts.hidden)

    try {
      const pages = context.pages()
      const page = pages.length > 0 ? pages[0] : await context.newPage()
      patchPage(page)
      await page.goto("https://muse.ai/")
      await keepChatPanel(page)

      return {
        async newChat(): Promise<void> {
          await newChat(page)
        },
        async reload(): Promise<{ freshChat: boolean }> {
          await page.reload()
          const freshChat =
            !page.url().includes("/thread/") || page.url().endsWith("/thread/new")
          if (freshChat) {
            await newChat(page)
          }
          return { freshChat }
        },
        async generate(input): Promise<GenerateResult> {
          return generateVideo(context, page, input)
        },
        async close(): Promise<void> {
          await context.close()
        },
      }
    } catch (err: unknown) {
      await context.close().catch(() => {})
      throw err
    }
  },

  async login(
    profileDir: string,
    opts: {
      maxMs: number
      pollMs?: number
      shouldStop?: () => Promise<boolean> | boolean
    }
  ): Promise<void> {
    let context: BrowserContext | null = null
    let isClosed = false
    let onCloseWake: (() => void) | null = null
    try {
      context = await launchMuseContext(profileDir, false)
      context.on("close", () => {
        isClosed = true
        onCloseWake?.()
      })
      const pages = context.pages()
      const page = pages.length > 0 ? pages[0] : await context.newPage()
      patchPage(page)
      await page.goto("https://muse.ai/")

      const pollMs = opts.pollMs ?? 2_000
      const deadline = Date.now() + opts.maxMs
      let panelKept = false
      while (!isClosed && Date.now() < deadline) {
        if (opts.shouldStop && (await opts.shouldStop())) {
          break
        }
        if (!panelKept) {
          try {
            if (await page.evaluate(CHAT_UI_JS)) {
              panelKept = true
              await keepChatPanel(page).catch(() => {})
            }
          } catch {
            // Trang có thể đang chuyển hướng OAuth hoặc cửa sổ đang đóng.
          }
        }
        const waitMs = Math.min(pollMs, Math.max(0, deadline - Date.now()))
        if (waitMs <= 0) break
        await new Promise<void>((resolve) => {
          if (isClosed) {
            resolve()
            return
          }
          let timer: ReturnType<typeof setTimeout> | null = null
          onCloseWake = () => {
            onCloseWake = null
            if (timer) clearTimeout(timer)
            resolve()
          }
          timer = setTimeout(() => {
            onCloseWake = null
            resolve()
          }, waitMs)
        })
      }
    } finally {
      onCloseWake = null
      if (context && !isClosed) {
        await context.close().catch(() => {})
      }
    }
  },

  async check(
    profileDir: string,
    opts?: { hidden?: boolean }
  ): Promise<"ok" | "expired"> {
    const hidden = opts?.hidden ?? true
    let context: BrowserContext | null = null
    try {
      context = await launchMuseContext(profileDir, hidden)
      const pages = context.pages()
      const page = pages.length > 0 ? pages[0] : await context.newPage()
      patchPage(page)
      await page.goto("https://muse.ai/")
      const stopSignal: { aborted: boolean; wake: (() => void) | null } = {
        aborted: false,
        wake: null,
      }
      const chatReady = page
        .waitForFunction(CHAT_UI_JS, undefined, { timeout: 30_000 })
        .then(() => "ok" as const)
      const loginDetected = detectLoginPaneQuickly(page, stopSignal)
      try {
        const outcome = await Promise.race([chatReady, loginDetected])
        return outcome === "ok" ? "ok" : "expired"
      } finally {
        stopSignal.aborted = true
        stopSignal.wake?.()
        chatReady.catch(() => {})
      }
    } catch (err: unknown) {
      if (!isTimeoutError(err)) {
        console.warn("[muse] check failed before CHAT_UI_JS timeout:", err)
      }
      return "expired"
    } finally {
      if (context) {
        await context.close().catch(() => {})
      }
    }
  },
}
