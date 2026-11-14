import { EventEmitter } from "node:events"
import { describe, expect, it, vi } from "vitest"

import {
  CRAWLER_BROWSER_SOURCE_MAP,
  checkCrawlerProfileLocked,
  checkCrawlerSourceUrl,
  findSystemChromeExecutable,
  getSourceBrowserSupport,
  isSourceBrowserSupported,
  launchCrawlerInteractiveBrowser,
} from "./crawler-browser"

function createMockChildProcess() {
  const emitter = new EventEmitter() as EventEmitter & {
    stdout: EventEmitter & { destroy: () => void }
    stderr: EventEmitter & { destroy: () => void }
    unref: () => void
    kill: () => void
  }
  const stdout = new EventEmitter() as EventEmitter & { destroy: () => void }
  stdout.destroy = vi.fn()
  const stderr = new EventEmitter() as EventEmitter & { destroy: () => void }
  stderr.destroy = vi.fn()

  emitter.stdout = stdout
  emitter.stderr = stderr
  emitter.unref = vi.fn()
  emitter.kill = vi.fn()

  return emitter
}

describe("Crawler Browser Support & Capabilities", () => {
  it("strictly allowlists only prompthero as verified browser profile supported source", () => {
    expect(isSourceBrowserSupported("prompthero")).toBe(true)
    expect(CRAWLER_BROWSER_SOURCE_MAP.prompthero.supported).toBe(true)
    expect(isSourceBrowserSupported("meigen")).toBe(false)
    expect(isSourceBrowserSupported("prompts-chat")).toBe(false)
    expect(isSourceBrowserSupported("youmind")).toBe(false)
    expect(isSourceBrowserSupported("unknown_source")).toBe(false)

    const chromePath = findSystemChromeExecutable()
    expect(chromePath === null || typeof chromePath === "string").toBe(true)
  })

  it("provides truthful explanations for why HTTP-client-only sources do not support browser launch", () => {
    const meigenSupport = getSourceBrowserSupport("meigen")
    expect(meigenSupport.supported).toBe(false)
    expect(meigenSupport.reasonVi).toContain("HTTP client độc lập")
    expect(meigenSupport.reasonEn).toContain("independent HTTP client")

    const chatSupport = getSourceBrowserSupport("prompts-chat")
    expect(chatSupport.supported).toBe(false)
    expect(chatSupport.reasonVi).toContain("HTTP client độc lập")

    const youmindSupport = getSourceBrowserSupport("youmind")
    expect(youmindSupport.supported).toBe(false)
    expect(youmindSupport.reasonVi).toContain("HTTP client độc lập")

    const promptheroSupport = getSourceBrowserSupport("prompthero")
    expect(promptheroSupport.supported).toBe(true)
    expect(promptheroSupport.defaultTargetUrl).toBe("https://prompthero.com")
  })

  it("checks crawler profile lock and prevents concurrent profile usage", async () => {
    // When locked
    const lockedResult = await checkCrawlerProfileLocked("prompthero", undefined, {
      checkFn: async () => true,
    })
    expect(lockedResult).toBe(true)

    // When unlocked
    const unlockedResult = await checkCrawlerProfileLocked("prompthero", undefined, {
      checkFn: async () => false,
    })
    expect(unlockedResult).toBe(false)
  })

  it("rejects unsafe source key in profile lock check", async () => {
    await expect(
      checkCrawlerProfileLocked("../unsafe", undefined)
    ).rejects.toThrow("UNSAFE_SOURCE_KEY")
  })
})

describe("launchCrawlerInteractiveBrowser", () => {
  it("rejects unsupported sources with SOURCE_NOT_SUPPORTING_BROWSER_PROFILE", async () => {
    const result = await launchCrawlerInteractiveBrowser("meigen")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toBe("SOURCE_NOT_SUPPORTING_BROWSER_PROFILE")
      expect(result.message).toContain("HTTP client độc lập")
    }
  })

  it("rejects when Chrome executable is not found on host", async () => {
    const result = await launchCrawlerInteractiveBrowser("prompthero", {
      chromeBin: "C:\\NonExistentPath\\chrome.exe",
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toBe("CHROME_NOT_FOUND")
      expect(result.message).toContain("Không tìm thấy trình duyệt Google Chrome")
    }
  })

  it("rejects when profile is already locked by another process", async () => {
    const result = await launchCrawlerInteractiveBrowser("prompthero", {
      chromeBin: process.execPath,
      checkLockFn: async () => true,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toBe("PROFILE_LOCKED")
      expect(result.message).toContain("đang được sử dụng hoặc chưa được đóng")
    }
  })

  it("only resolves success AFTER launcher signals LAUNCHED", async () => {
    const mockChild = createMockChildProcess()
    const spawnProcessMock = vi.fn().mockImplementation(() => {
      // Simulate launcher starting and emitting LAUNCHED after 5ms
      setTimeout(() => {
        mockChild.stdout.emit("data", Buffer.from("LAUNCHED\n"))
      }, 5)
      return mockChild
    })

    const result = await launchCrawlerInteractiveBrowser("prompthero", {
      chromeBin: process.execPath,
      checkLockFn: async () => false,
      spawnProcess: spawnProcessMock as unknown as typeof import("node:child_process")["spawn"],
      customRoot: "D:/temp-profiles",
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.sourceKey).toBe("prompthero")
      expect(result.profileSafeName).toBe("prompthero")
      expect(result.message).toContain("Đã mở trình duyệt Chrome")
    }
    expect(mockChild.unref).toHaveBeenCalled()
    expect(spawnProcessMock).toHaveBeenCalled()
    const spawnArgs = spawnProcessMock.mock.calls[0][1]
    expect(spawnArgs).toContain("automation.browser.interactive_launcher")
    expect(spawnArgs).toContain("--url")
    expect(spawnArgs).toContain("https://prompthero.com")
  })

  it("sanitizes launcher errors without leaking internal system error messages", async () => {
    // Case 1: Early exit code 10 (profile locked)
    const mockChildLocked = createMockChildProcess()
    const spawnLockedMock = vi.fn().mockImplementation(() => {
      setTimeout(() => {
        mockChildLocked.emit("close", 10)
      }, 5)
      return mockChildLocked
    })

    const resultLocked = await launchCrawlerInteractiveBrowser("prompthero", {
      chromeBin: process.execPath,
      checkLockFn: async () => false,
      spawnProcess: spawnLockedMock as unknown as typeof import("node:child_process")["spawn"],
    })
    expect(resultLocked.ok).toBe(false)
    if (!resultLocked.ok) {
      expect(resultLocked.error).toBe("PROFILE_LOCKED")
      expect(resultLocked.message).toContain("Browser profile của crawler hiện đang được sử dụng")
      expect(resultLocked.message).not.toContain("Error:")
    }

    // Case 2: Process spawn error (e.g. ENOENT)
    const mockChildErr = createMockChildProcess()
    const spawnErrMock = vi.fn().mockImplementation(() => {
      setTimeout(() => {
        mockChildErr.emit("error", new Error("spawn UNKNOWN /internal/sys/path ENOENT"))
      }, 5)
      return mockChildErr
    })

    const resultErr = await launchCrawlerInteractiveBrowser("prompthero", {
      chromeBin: process.execPath,
      checkLockFn: async () => false,
      spawnProcess: spawnErrMock as unknown as typeof import("node:child_process")["spawn"],
    })
    expect(resultErr.ok).toBe(false)
    if (!resultErr.ok) {
      expect(resultErr.error).toBe("LAUNCH_FAILED")
      expect(resultErr.message).toBe("Không thể khởi chạy tiến trình mở trình duyệt trên máy chủ.")
      expect(resultErr.message).not.toContain("ENOENT")
      expect(resultErr.message).not.toContain("/internal/sys/path")
    }
  })
})

describe("checkCrawlerSourceUrl", () => {
  it("rejects unsupported source with truthful limitation", async () => {
    const result = await checkCrawlerSourceUrl("meigen")
    expect(result.status).toBe("unsupported")
    expect(result.code).toBe("SOURCE_NOT_SUPPORTING_BROWSER_PROFILE")
    expect(result.message).toContain("HTTP client độc lập")
  })

  it("reports profile_in_use when profile is locked by another process", async () => {
    const result = await checkCrawlerSourceUrl("prompthero", {
      checkLockFn: async () => true, // locked
    })
    expect(result.status).toBe("profile_in_use")
    expect(result.code).toBe("PROFILE_LOCKED")
    expect(result.message).toContain("đang được sử dụng")
  })

  it("strictly enforces server-configured target URL and correctly classifies results", async () => {
    // 1. Accessible
    const accessibleResult = await checkCrawlerSourceUrl("prompthero", {
      checkLockFn: async () => false,
      runnerFn: async (_key, targetUrl) => {
        expect(targetUrl).toBe("https://prompthero.com")
        return {
          status: "accessible",
          sourceKey: "prompthero",
          code: "ACCESSIBLE",
          statusCode: 200,
          finalUrl: "https://prompthero.com",
          message: "Vào được URL nguồn thành công bằng browser profile.",
        }
      },
    })
    expect(accessibleResult.status).toBe("accessible")
    expect(accessibleResult.code).toBe("ACCESSIBLE")

    // 2. Login required
    const loginResult = await checkCrawlerSourceUrl("prompthero", {
      checkLockFn: async () => false,
      runnerFn: async () => ({
        status: "login_required",
        sourceKey: "prompthero",
        code: "LOGIN_REQUIRED",
        statusCode: 200,
        finalUrl: "https://prompthero.com/login",
        message: "Bị chuyển đến trang đăng nhập. Cần thực hiện Đăng nhập để lưu phiên.",
      }),
    })
    expect(loginResult.status).toBe("login_required")
    expect(loginResult.code).toBe("LOGIN_REQUIRED")

    // 3. Challenge / CAPTCHA (crucial: even if status code is 200!)
    const challengeResult = await checkCrawlerSourceUrl("prompthero", {
      checkLockFn: async () => false,
      runnerFn: async () => ({
        status: "challenge",
        sourceKey: "prompthero",
        code: "CHALLENGE_DETECTED",
        statusCode: 200, // HTTP 200 of challenge page must NOT be treated as success
        finalUrl: "https://prompthero.com",
        message: "Gặp thử thách Cloudflare/CAPTCHA bảo vệ trang web.",
      }),
    })
    expect(challengeResult.status).toBe("challenge")
    expect(challengeResult.code).toBe("CHALLENGE_DETECTED")

    // 4. Network error
    const netErrResult = await checkCrawlerSourceUrl("prompthero", {
      checkLockFn: async () => false,
      runnerFn: async () => ({
        status: "network_error",
        sourceKey: "prompthero",
        code: "NETWORK_ERROR",
        message: "Lỗi kết nối mạng: không thể tải URL nguồn cấu hình.",
      }),
    })
    expect(netErrResult.status).toBe("network_error")
    expect(netErrResult.code).toBe("NETWORK_ERROR")
  })
})
