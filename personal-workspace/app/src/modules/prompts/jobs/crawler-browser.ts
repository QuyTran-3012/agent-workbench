import "server-only"

import { spawn } from "node:child_process"
import * as fs from "node:fs"
import * as path from "node:path"

import { isSafePathSegment } from "../contracts"
import {
  resolveBrowserProfileDir,
  resolvePythonExecutable,
  WORKSPACE_ROOT,
} from "./protocol"

export type SourceBrowserSupportInfo = {
  supported: boolean
  sourceKey: string
  defaultTargetUrl?: string
  reasonVi?: string
  reasonEn?: string
}

export const CRAWLER_BROWSER_SOURCE_MAP: Record<string, SourceBrowserSupportInfo> = {
  prompthero: {
    supported: true,
    sourceKey: "prompthero",
    defaultTargetUrl: "https://prompthero.com",
  },
  meigen: {
    supported: false,
    sourceKey: "meigen",
    reasonVi: "Nguồn MeiGen sử dụng HTTP client độc lập (curl_cffi/requests), không chia sẻ phiên với browser profile.",
    reasonEn: "MeiGen uses an independent HTTP client (curl_cffi/requests) that does not share sessions with browser profiles.",
  },
  "prompts-chat": {
    supported: false,
    sourceKey: "prompts-chat",
    reasonVi: "Nguồn prompts.chat sử dụng HTTP client độc lập (requests), không chia sẻ phiên với browser profile.",
    reasonEn: "prompts.chat uses an independent HTTP client (requests) that does not share sessions with browser profiles.",
  },
  youmind: {
    supported: false,
    sourceKey: "youmind",
    reasonVi: "Nguồn YouMind sử dụng HTTP client độc lập (requests), không chia sẻ phiên với browser profile.",
    reasonEn: "YouMind uses an independent HTTP client (requests) that does not share sessions with browser profiles.",
  },
}

export function getSourceBrowserSupport(sourceKey: string): SourceBrowserSupportInfo {
  return (
    CRAWLER_BROWSER_SOURCE_MAP[sourceKey] ?? {
      supported: false,
      sourceKey,
      reasonVi: `Nguồn '${sourceKey}' không hỗ trợ phiên trình duyệt hoặc chưa được kiểm chứng.`,
      reasonEn: `Source '${sourceKey}' does not support browser profiles or has not been verified.`,
    }
  )
}

export function isSourceBrowserSupported(sourceKey: string): boolean {
  return getSourceBrowserSupport(sourceKey).supported
}

export function findSystemChromeExecutable(): string | null {
  const candidates: string[] = []

  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || ""
    const programFiles = process.env["ProgramFiles"] || "C:\\Program Files"
    const programFilesX86 =
      process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)"

    candidates.push(
      path.join(programFiles, "Google\\Chrome\\Application\\chrome.exe"),
      path.join(programFilesX86, "Google\\Chrome\\Application\\chrome.exe"),
      path.join(localAppData, "Google\\Chrome\\Application\\chrome.exe"),
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
    )
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    )
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser"
    )
  }

  for (const cand of candidates) {
    if (cand && fs.existsSync(/*turbopackIgnore: true*/ cand)) {
      return path.resolve(cand)
    }
  }

  return null
}

export type CheckProfileLockOptions = {
  pythonBin?: string
  checkFn?: (profileDir: string) => Promise<boolean>
}

/**
 * Checks whether the crawler's browser profile is currently locked by checking
 * the filesystem lock via automation.browser.profile.is_profile_locked.
 */
export async function checkCrawlerProfileLocked(
  sourceKey: string,
  customRoot?: string,
  options?: CheckProfileLockOptions
): Promise<boolean> {
  if (!isSafePathSegment(sourceKey)) {
    throw new Error("UNSAFE_SOURCE_KEY")
  }

  const profileDir = resolveBrowserProfileDir(sourceKey, customRoot)

  if (options?.checkFn) {
    return options.checkFn(profileDir)
  }

  const pythonBin = options?.pythonBin ?? resolvePythonExecutable()

  return new Promise<boolean>((resolve) => {
    try {
      const proc = spawn(
        pythonBin,
        [
          "-c",
          "import sys; sys.path.insert(0, '.'); from automation.browser.profile import is_profile_locked; sys.exit(1 if is_profile_locked(sys.argv[1]) else 0)",
          profileDir,
        ],
        {
          cwd: WORKSPACE_ROOT,
          stdio: "ignore",
          windowsHide: true,
        }
      )

      proc.on("close", (code) => {
        resolve(code === 1)
      })

      proc.on("error", () => {
        resolve(false)
      })
    } catch {
      resolve(false)
    }
  })
}

export type LaunchCrawlerBrowserOptions = {
  customRoot?: string
  chromeBin?: string
  pythonBin?: string
  url?: string
  spawnProcess?: typeof spawn
  checkLockFn?: (profileDir: string) => Promise<boolean>
  launchTimeoutMs?: number
}

export type LaunchCrawlerBrowserResult =
  | { ok: true; sourceKey: string; profileSafeName: string; message: string }
  | { ok: false; error: string; message: string }

/**
 * Launches an interactive Chrome window with the crawler's isolated persistent profile
 * on the machine running the worker. The user manually solves the challenge or logs in.
 *
 * Verifies that the launcher has actually started Chrome before resolving success.
 * All launch errors are mapped to safe, sanitized user messages without leaking system internals.
 */
export async function launchCrawlerInteractiveBrowser(
  sourceKey: string,
  options?: LaunchCrawlerBrowserOptions
): Promise<LaunchCrawlerBrowserResult> {
  const support = getSourceBrowserSupport(sourceKey)
  if (!support.supported) {
    return {
      ok: false,
      error: "SOURCE_NOT_SUPPORTING_BROWSER_PROFILE",
      message:
        support.reasonVi ||
        `Nguồn '${sourceKey}' không hỗ trợ phiên trình duyệt browser profile.`,
    }
  }

  if (!isSafePathSegment(sourceKey)) {
    return {
      ok: false,
      error: "INVALID_SOURCE_KEY",
      message: "Tên nguồn không hợp lệ.",
    }
  }

  const chromeBin = options?.chromeBin ?? findSystemChromeExecutable()
  if (!chromeBin || !fs.existsSync(/*turbopackIgnore: true*/ chromeBin)) {
    return {
      ok: false,
      error: "CHROME_NOT_FOUND",
      message:
        "Không tìm thấy trình duyệt Google Chrome trên máy chủ để mở profile. Vui lòng cài đặt Chrome hoặc kiểm tra đường dẫn.",
    }
  }

  const profileDir = resolveBrowserProfileDir(sourceKey, options?.customRoot)

  const isLocked = options?.checkLockFn
    ? await options.checkLockFn(profileDir)
    : await checkCrawlerProfileLocked(sourceKey, options?.customRoot, {
        pythonBin: options?.pythonBin,
      })

  if (isLocked) {
    return {
      ok: false,
      error: "PROFILE_LOCKED",
      message:
        "Browser profile của crawler hiện đang được sử dụng hoặc chưa được đóng. Vui lòng kiểm tra và đóng các cửa sổ Chrome liên quan trước khi thử lại.",
    }
  }

  // Strict server-side URL resolution: does not allow arbitrary caller URLs
  const targetUrl = options?.url ?? support.defaultTargetUrl ?? "https://prompthero.com"
  const pythonBin = options?.pythonBin ?? resolvePythonExecutable()
  const spawnFn = options?.spawnProcess ?? spawn
  const timeoutMs = options?.launchTimeoutMs ?? 5000

  try {
    return await new Promise<LaunchCrawlerBrowserResult>((resolve) => {
      let settled = false

      let child: ReturnType<typeof spawnFn>
      try {
        child = spawnFn(
          pythonBin,
          [
            "-m",
            "automation.browser.interactive_launcher",
            "--profile",
            profileDir,
            "--url",
            targetUrl,
            "--chrome-bin",
            chromeBin,
          ],
          {
            cwd: WORKSPACE_ROOT,
            detached: true,
            stdio: ["ignore", "pipe", "pipe"],
            windowsHide: false,
          }
        )
      } catch {
        resolve({
          ok: false,
          error: "LAUNCH_FAILED",
          message: "Không thể khởi chạy tiến trình mở trình duyệt trên máy chủ.",
        })
        return
      }

      let stdoutData = ""
      let stderrData = ""

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true
          try {
            child.kill()
          } catch {}
          resolve({
            ok: false,
            error: "LAUNCH_TIMEOUT",
            message: "Quá thời gian chờ khởi chạy trình duyệt trên máy chủ.",
          })
        }
      }, timeoutMs)

      child.stdout?.on("data", (chunk: Buffer | string) => {
        stdoutData += chunk.toString()
        if (!settled && stdoutData.includes("LAUNCHED")) {
          settled = true
          clearTimeout(timer)
          try {
            child.stdout?.destroy()
            child.stderr?.destroy()
            child.unref()
          } catch {}
          resolve({
            ok: true,
            sourceKey,
            profileSafeName: sourceKey,
            message:
              "Đã mở trình duyệt Chrome với profile riêng của crawler trên máy chủ. Hãy tự hoàn tất xác thực trên cửa sổ trình duyệt, sau đó đóng trình duyệt và bấm 'Tiếp tục chạy'.",
          })
        }
      })

      child.stderr?.on("data", (chunk: Buffer | string) => {
        stderrData += chunk.toString()
      })

      child.on("error", () => {
        if (!settled) {
          settled = true
          clearTimeout(timer)
          resolve({
            ok: false,
            error: "LAUNCH_FAILED",
            message: "Không thể khởi chạy tiến trình mở trình duyệt trên máy chủ.",
          })
        }
      })

      child.on("close", (code) => {
        if (!settled) {
          settled = true
          clearTimeout(timer)
          if (code === 10 || stderrData.includes("PROFILE_LOCKED")) {
            resolve({
              ok: false,
              error: "PROFILE_LOCKED",
              message:
                "Browser profile của crawler hiện đang được sử dụng hoặc chưa được đóng. Vui lòng kiểm tra và đóng các cửa sổ Chrome liên quan trước khi thử lại.",
            })
          } else if (code === 11 || stderrData.includes("CHROME_NOT_FOUND")) {
            resolve({
              ok: false,
              error: "CHROME_NOT_FOUND",
              message:
                "Không tìm thấy trình duyệt Google Chrome trên máy chủ để mở profile. Vui lòng cài đặt Chrome hoặc kiểm tra đường dẫn.",
            })
          } else {
            resolve({
              ok: false,
              error: "LAUNCH_FAILED",
              message: "Khởi chạy trình duyệt thất bại trên máy chủ.",
            })
          }
        }
      })
    })
  } catch {
    return {
      ok: false,
      error: "LAUNCH_FAILED",
      message: "Không thể mở trình duyệt do lỗi hệ thống.",
    }
  }
}

export type CheckUrlResultStatus =
  | "accessible"
  | "login_required"
  | "challenge"
  | "network_error"
  | "profile_in_use"
  | "unsupported"
  | "error"

export type CheckUrlResult = {
  status: CheckUrlResultStatus
  sourceKey: string
  code: string
  message: string
  statusCode?: number
  finalUrl?: string
}

export type CheckCrawlerSourceUrlOptions = {
  customRoot?: string
  pythonBin?: string
  checkLockFn?: (profileDir: string) => Promise<boolean>
  runnerFn?: (sourceKey: string, targetUrl: string, profileDir: string) => Promise<CheckUrlResult>
  timeoutMs?: number
}

/**
 * Checks connectivity to the crawler source's configured URL using its persistent browser profile.
 *
 * Strictly enforces:
 * - Fixed URL from server configuration; no arbitrary URL accepted from client.
 * - Profile isolation per source.
 * - Accurate classification:
 *     - accessible (HTTP 200, no challenge, no login redirect)
 *     - login_required (redirected to /login, /signin, etc.)
 *     - challenge (Cloudflare Turnstile or CAPTCHA; never treated as success even if HTTP 200)
 *     - network_error (DNS, timeout, connection failure)
 *     - profile_in_use (profile locked by worker or launcher)
 *     - unsupported (source uses HTTP client, no browser profile)
 */
export async function checkCrawlerSourceUrl(
  sourceKey: string,
  options?: CheckCrawlerSourceUrlOptions
): Promise<CheckUrlResult> {
  if (!isSafePathSegment(sourceKey)) {
    return {
      status: "error",
      sourceKey,
      code: "INVALID_SOURCE_KEY",
      message: "Tên nguồn không hợp lệ.",
    }
  }

  const support = getSourceBrowserSupport(sourceKey)
  if (!support.supported) {
    return {
      status: "unsupported",
      sourceKey,
      code: "SOURCE_NOT_SUPPORTING_BROWSER_PROFILE",
      message:
        support.reasonVi ||
        `Nguồn '${sourceKey}' sử dụng HTTP client độc lập, không hỗ trợ kiểm tra qua browser profile.`,
    }
  }

  // Strict server-configured target URL: never accept arbitrary URL
  const targetUrl = support.defaultTargetUrl ?? "https://prompthero.com"
  const profileDir = resolveBrowserProfileDir(sourceKey, options?.customRoot)

  const isLocked = options?.checkLockFn
    ? await options.checkLockFn(profileDir)
    : await checkCrawlerProfileLocked(sourceKey, options?.customRoot, {
        pythonBin: options?.pythonBin,
      })

  if (isLocked) {
    return {
      status: "profile_in_use",
      sourceKey,
      code: "PROFILE_LOCKED",
      message:
        "Browser profile của crawler hiện đang được sử dụng hoặc chưa được đóng. Vui lòng kiểm tra và đóng các cửa sổ Chrome liên quan trước khi thử lại.",
    }
  }

  if (options?.runnerFn) {
    return options.runnerFn(sourceKey, targetUrl, profileDir)
  }

  const pythonBin = options?.pythonBin ?? resolvePythonExecutable()
  const timeoutMs = options?.timeoutMs ?? 20000

  return new Promise<CheckUrlResult>((resolve) => {
    let settled = false

    let child: ReturnType<typeof spawn>
    try {
      child = spawn(
        pythonBin,
        [
          "-m",
          "automation.browser.url_checker",
          "--profile",
          profileDir,
          "--url",
          targetUrl,
          "--timeout",
          String(Math.floor(timeoutMs / 1000)),
        ],
        {
          cwd: WORKSPACE_ROOT,
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        }
      )
    } catch {
      resolve({
        status: "error",
        sourceKey,
        code: "CHECK_LAUNCH_FAILED",
        message: "Không thể khởi chạy công cụ kiểm tra URL trên máy chủ.",
      })
      return
    }

    let stdoutData = ""
    let stderrData = ""

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        try {
          child.kill()
        } catch {}
        resolve({
          status: "network_error",
          sourceKey,
          code: "TIMEOUT",
          message: "Quá thời gian chờ khi kiểm tra URL nguồn.",
        })
      }
    }, timeoutMs + 3000)

    child.stdout?.on("data", (chunk: Buffer | string) => {
      stdoutData += chunk.toString()
    })

    child.stderr?.on("data", (chunk: Buffer | string) => {
      stderrData += chunk.toString()
    })

    child.on("error", () => {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        resolve({
          status: "error",
          sourceKey,
          code: "CHECK_EXEC_ERROR",
          message: "Lỗi thực thi công cụ kiểm tra URL trên máy chủ.",
        })
      }
    })

    child.on("close", () => {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        if (stderrData.includes("PROFILE_LOCKED")) {
          resolve({
            status: "profile_in_use",
            sourceKey,
            code: "PROFILE_LOCKED",
            message:
              "Browser profile của crawler hiện đang được sử dụng hoặc chưa được đóng.",
          })
          return
        }
        try {
          const lines = stdoutData.trim().split("\n")
          const lastLine = lines[lines.length - 1]
          const parsed = JSON.parse(lastLine)
          if (
            parsed &&
            typeof parsed.status === "string" &&
            typeof parsed.code === "string" &&
            typeof parsed.message === "string"
          ) {
            resolve({
              status: parsed.status,
              sourceKey,
              code: parsed.code,
              message: parsed.message,
              statusCode:
                typeof parsed.statusCode === "number"
                  ? parsed.statusCode
                  : undefined,
              finalUrl:
                typeof parsed.finalUrl === "string" ? parsed.finalUrl : undefined,
            })
            return
          }
        } catch {}

        resolve({
          status: "error",
          sourceKey,
          code: "CHECK_OUTPUT_INVALID",
          message: "Kết quả kiểm tra URL không hợp lệ hoặc tiến trình bị gián đoạn.",
        })
      }
    })
  })
}
