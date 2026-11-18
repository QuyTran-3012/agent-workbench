import { stat } from "node:fs/promises"
import path from "node:path"
import { chromium, type BrowserContext, type Page } from "playwright-core"

export const TIKTOK_STUDIO_UPLOAD_URL =
  "https://www.tiktok.com/tiktokstudio/upload?from=webapp&tab=video"

export type TikTokPublishScriptOptions = {
  profileDir: string
  videoPath: string
  caption: string
  mode?: "draft" | "post"
  visible?: boolean
  timeoutMs?: number
  shouldStop?: () => Promise<boolean> | boolean
  onLog?: (message: string) => void | Promise<void>
}

export type TikTokPublishScriptResult = {
  uploadConfirmed: true
  captionFilled: true
  copyrightChecked: true
  action: "draft_saved" | "posted"
}

export class TikTokPublishScriptError extends Error {
  constructor(
    readonly code:
      | "INVALID_VIDEO"
      | "SESSION_EXPIRED"
      | "TIKTOK_CHALLENGE"
      | "UPLOAD_NOT_CONFIRMED"
      | "CAPTION_NOT_FOUND"
      | "COPYRIGHT_ISSUE"
      | "COPYRIGHT_CHECK_TIMEOUT"
      | "CANCELLED",
    message: string,
  ) {
    super(message)
    this.name = "TikTokPublishScriptError"
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function humanPause(minMs = 250, maxMs = 850): Promise<void> {
  // Nhịp chờ ngắn để UI kịp ổn định; không dùng để né challenge/anti-bot.
  const ms = Math.floor(minMs + Math.random() * (maxMs - minMs))
  await sleep(ms)
}

async function log(options: TikTokPublishScriptOptions, message: string): Promise<void> {
  await options.onLog?.(message)
}

async function checkCancelled(options: TikTokPublishScriptOptions): Promise<void> {
  if (await options.shouldStop?.()) {
    throw new TikTokPublishScriptError("CANCELLED", "TikTok publish was cancelled")
  }
}

async function detectChallenge(page: Page): Promise<void> {
  const url = page.url().toLowerCase()
  const body = (await page.locator("body").innerText().catch(() => "")).toLowerCase()
  if (
    /captcha|security check|verify you(?:'|’)re human|verify your identity|robot check|xác minh/.test(
      `${url}\n${body}`,
    )
  ) {
    throw new TikTokPublishScriptError(
      "TIKTOK_CHALLENGE",
      "TikTok yêu cầu CAPTCHA hoặc security challenge; đã dừng để người dùng xử lý.",
    )
  }
}

async function launchContext(profileDir: string, visible: boolean): Promise<BrowserContext> {
  return chromium.launchPersistentContext(profileDir, {
    channel: "chrome",
    headless: false,
    locale: "vi-VN",
    viewport: { width: 1280, height: 800 },
    args: [
      "--lang=vi-VN",
      ...(visible ? ["--window-position=80,60"] : ["--window-position=-32000,-32000"]),
    ],
  })
}

async function uploadVideo(page: Page, options: TikTokPublishScriptOptions): Promise<void> {
  const deadline = Date.now() + Math.min(options.timeoutMs ?? 120_000, 30_000)
  let chooseButton = page.locator('[data-e2e="select_video_button"]').first()
  const fileInput = page.locator('input[type="file"]').first()
  while (Date.now() < deadline) {
    await checkCancelled(options)
    await detectChallenge(page)
    if (await chooseButton.isVisible().catch(() => false)) break
    const textButton = page.getByRole("button", { name: /Chọn video|Select video|Upload video/i }).first()
    if (await textButton.isVisible().catch(() => false)) {
      chooseButton = textButton
      break
    }
    if (await fileInput.count()) break
    await sleep(500)
  }

  if (await chooseButton.isVisible().catch(() => false)) {
    const chooserPromise = page.waitForEvent("filechooser", { timeout: 15_000 })
    await chooseButton.hover()
    await humanPause()
    await chooseButton.click()
    const chooser = await chooserPromise
    await chooser.setFiles(options.videoPath)
    return
  }

  if (await fileInput.count()) {
    await fileInput.setInputFiles(options.videoPath)
    return
  }

  {
    throw new TikTokPublishScriptError(
      "UPLOAD_NOT_CONFIRMED",
      `Không tìm thấy nút chọn video hoặc input file trên TikTok Studio (URL: ${page.url()}).`,
    )
  }
}

async function waitForUploadDone(page: Page, options: TikTokPublishScriptOptions): Promise<void> {
  const deadline = Date.now() + (options.timeoutMs ?? 120_000)
  const status = page.locator('.info-status.success').filter({ hasText: /Đã tải lên|Uploaded/i }).first()
  while (Date.now() < deadline) {
    await checkCancelled(options)
    await detectChallenge(page)
    if (await status.count() && await status.isVisible().catch(() => false)) return
    const body = (await page.locator("body").innerText().catch(() => ""))
    if (/Đã tải lên|Uploaded/i.test(body) && /100%/.test(body)) return
    await sleep(500)
  }
  throw new TikTokPublishScriptError("UPLOAD_NOT_CONFIRMED", "Không xác nhận được upload đã hoàn tất.")
}

async function fillCaption(page: Page, caption: string): Promise<void> {
  const editor = page.locator('[data-e2e="caption_container"] [contenteditable="true"]').first()
  if (!(await editor.count())) {
    throw new TikTokPublishScriptError("CAPTION_NOT_FOUND", "Không tìm thấy ô caption TikTok Studio.")
  }
  await editor.click()
  await editor.press("ControlOrMeta+A")
  await editor.fill(caption)
  const actual = await editor.innerText().catch(() => "")
  if (actual.trim() !== caption.trim()) {
    throw new TikTokPublishScriptError("CAPTION_NOT_FOUND", "TikTok chưa nhận đủ caption sau khi điền.")
  }
  await editor.press("Escape").catch(() => {})
  await editor.evaluate((element) => (element as HTMLElement).blur()).catch(() => {})
  await page.keyboard.press("Escape").catch(() => {})
}

async function checkCopyright(page: Page, options: TikTokPublishScriptOptions): Promise<void> {
  let container = page.locator('[data-e2e="copyright_container"]').filter({ hasText: /Kiểm tra bản quyền nhạc|Music copyright check/i }).first()
  if (!(await container.count())) container = page.locator('[data-e2e="copyright_container"]').first()
  await container.waitFor({ state: "visible", timeout: Math.min(options.timeoutMs ?? 120_000, 30_000) }).catch(() => {
    throw new TikTokPublishScriptError("COPYRIGHT_CHECK_TIMEOUT", "Không tìm thấy vùng kiểm tra bản quyền nhạc.")
  })

  const switchState = container.locator('[data-layout="switch-root"] [aria-checked]').first()
  const checked = await switchState.getAttribute("aria-checked").catch(() => null)
  if (checked !== "true") {
    await container.locator('[data-layout="switch-root"]').click()
  }

  const deadline = Date.now() + Math.min(options.timeoutMs ?? 120_000, 60_000)
  const successResult = container.locator('.status-result.status-success').first()
  let lastText = ""
  while (Date.now() < deadline) {
    await checkCancelled(options)
    await detectChallenge(page)
    const text = await container.innerText().catch(() => "")
    lastText = text.trim().replace(/\s+/g, " ")
    const className = (await container.getAttribute("class")) ?? ""
    const hasSuccess =
      (await successResult.count()) > 0 ||
      /Không phát hiện vấn đề nào|No issues found/i.test(text) ||
      /status-success/.test(className)
    if (hasSuccess) return
    if (/vấn đề|issue|copyright|bản quyền/i.test(text) && /warning|error|fail|problem|vi phạm|không thể/i.test(text)) {
      throw new TikTokPublishScriptError("COPYRIGHT_ISSUE", `TikTok báo vấn đề bản quyền: ${text.trim()}`)
    }
    await sleep(700)
  }
  await log(options, `Bản quyền nhạc chưa trả kết quả: ${lastText.slice(0, 240)}`)
  throw new TikTokPublishScriptError("COPYRIGHT_CHECK_TIMEOUT", "Kiểm tra bản quyền nhạc chưa trả kết quả trong 60 giây.")
}

async function finishTikTokAction(page: Page, mode: "draft" | "post"): Promise<"draft_saved" | "posted"> {
  const button = page.getByRole("button", { name: mode === "post" ? /^(Post|Đăng)$/i : /^(Save draft|Lưu bản nháp)$/i }).last()
  await button.waitFor({ state: "visible", timeout: 15_000 })
  await button.scrollIntoViewIfNeeded()
  await humanPause(450, 1_000)
  await button.click()
  return mode === "post" ? "posted" : "draft_saved"
}

/**
 * Uploads a video, waits for TikTok's upload confirmation, fills the caption,
 * and waits for the copyright check. It keeps the page open for inspection,
 * then saves a draft or posts according to the selected mode.
 */
export async function runTikTokUploadAndCopyrightCheck(
  options: TikTokPublishScriptOptions,
): Promise<TikTokPublishScriptResult> {
  const videoPath = path.resolve(options.videoPath)
  const profileDir = path.resolve(options.profileDir)
  const video = await stat(videoPath).catch(() => null)
  if (!video?.isFile() || video.size <= 0) {
    throw new TikTokPublishScriptError("INVALID_VIDEO", "Video file không tồn tại hoặc rỗng.")
  }
  if (!options.caption.trim()) {
    throw new TikTokPublishScriptError("CAPTION_NOT_FOUND", "Caption không được để trống.")
  }

  let context: BrowserContext | null = null
  try {
    await log(options, "Đang mở TikTok Studio upload")
    context = await launchContext(profileDir, options.visible ?? true)
    const page = context.pages()[0] ?? await context.newPage()
    await page.goto(TIKTOK_STUDIO_UPLOAD_URL, { waitUntil: "domcontentloaded", timeout: 45_000 })
    await detectChallenge(page)
    if (/\/login/i.test(page.url())) {
      throw new TikTokPublishScriptError("SESSION_EXPIRED", "TikTok session đã hết hạn; cần đăng nhập lại.")
    }

    await log(options, "Đang chọn video")
    await uploadVideo(page, { ...options, videoPath })
    await humanPause(500, 1_200)
    await log(options, "Đang chờ TikTok xác nhận upload hoàn tất")
    await waitForUploadDone(page, options)
    await log(options, "Upload đã hoàn tất; đang điền caption")
    await fillCaption(page, options.caption)
    await humanPause(350, 900)
    await log(options, "Đang chờ kiểm tra bản quyền")
    await checkCopyright(page, options)
    await log(options, "Kiểm tra bản quyền không phát hiện vấn đề")
    await log(options, "Giữ trang TikTok mở 30 giây để kiểm tra")
    await sleep(30_000)
    const action = await finishTikTokAction(page, options.mode ?? "draft")
    await log(options, action === "posted" ? "Đã bấm Đăng trên TikTok" : "Đã bấm Lưu bản nháp trên TikTok")
    return { uploadConfirmed: true, captionFilled: true, copyrightChecked: true, action }
  } finally {
    await context?.close().catch(() => {})
  }
}
