import { beforeEach, describe, expect, it, vi } from "vitest"
import { CHAT_UI_JS } from "./page-scripts"
import { MuseError } from "./types"

const mocks = vi.hoisted(() => ({
  launchPersistentContext: vi.fn(),
}))

vi.mock("playwright-core", () => ({
  chromium: {
    launchPersistentContext: mocks.launchPersistentContext,
  },
}))

import { patchPage, playwrightMuse } from "./driver"

function makeMockPage(overrides: {
  goto?: ReturnType<typeof vi.fn>
  waitForFunction?: ReturnType<typeof vi.fn>
  isVisible?: ReturnType<typeof vi.fn>
}) {
  const plusLocator = {
    first: () => ({
      isVisible: overrides.isVisible ?? vi.fn().mockResolvedValue(true),
    }),
  }

  return {
    goto: overrides.goto ?? vi.fn().mockResolvedValue(undefined),
    waitForFunction: overrides.waitForFunction ?? vi.fn().mockResolvedValue(undefined),
    evaluate: vi.fn(),
    locator: vi.fn().mockReturnValue(plusLocator),
  }
}

describe("playwrightMuse.open", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("throws MuseError(SESSION_EXPIRED) and closes context when CHAT_UI_JS times out", async () => {
    const closeMock = vi.fn().mockResolvedValue(undefined)
    const timeoutErr = Object.assign(
      new Error("page.waitForFunction: Timeout 60000ms exceeded."),
      { name: "TimeoutError" }
    )
    const waitForFunction = vi.fn(async (fn: unknown) => {
      if (
        fn === CHAT_UI_JS ||
        (typeof fn === "function" && fn.toString().includes("hatch-chat-compose"))
      ) {
        throw timeoutErr
      }
      return undefined
    })

    const mockPage = makeMockPage({ waitForFunction })
    mocks.launchPersistentContext.mockResolvedValue({
      pages: () => [mockPage],
      newPage: vi.fn(),
      close: closeMock,
    })

    await expect(
      playwrightMuse.open("/tmp/fake-profile", { hidden: true })
    ).rejects.toMatchObject({
      name: "MuseError",
      code: "SESSION_EXPIRED",
    })
    expect(closeMock).toHaveBeenCalledTimes(1)
  })

  it("rethrows original TimeoutError (not SESSION_EXPIRED) and closes context when page.goto times out", async () => {
    const closeMock = vi.fn().mockResolvedValue(undefined)
    const gotoTimeout = Object.assign(
      new Error("page.goto: Timeout 30000ms exceeded."),
      { name: "TimeoutError" }
    )
    const mockPage = makeMockPage({
      goto: vi.fn().mockRejectedValue(gotoTimeout),
    })

    mocks.launchPersistentContext.mockResolvedValue({
      pages: () => [mockPage],
      newPage: vi.fn(),
      close: closeMock,
    })

    const thrown = await playwrightMuse
      .open("/tmp/fake-profile", { hidden: true })
      .catch((e: unknown) => e)

    expect(thrown).toBe(gotoTimeout)
    expect(thrown).not.toBeInstanceOf(MuseError)
    expect(closeMock).toHaveBeenCalledTimes(1)
  })

  it("rethrows original network error and closes context when page.goto fails", async () => {
    const closeMock = vi.fn().mockResolvedValue(undefined)
    const netErr = new Error("net::ERR_NAME_NOT_RESOLVED")
    const mockPage = makeMockPage({
      goto: vi.fn().mockRejectedValue(netErr),
    })

    mocks.launchPersistentContext.mockResolvedValue({
      pages: () => [mockPage],
      newPage: vi.fn(),
      close: closeMock,
    })

    await expect(
      playwrightMuse.open("/tmp/fake-profile", { hidden: false })
    ).rejects.toBe(netErr)
    expect(closeMock).toHaveBeenCalledTimes(1)
  })
})

describe("playwrightMuse.login", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("stops early, closes Chrome context, and does not wait maxMs when shouldStop becomes true", async () => {
    vi.useFakeTimers()
    try {
      const closeListeners: Array<() => void> = []
      const closeMock = vi.fn(async () => {
        for (const cb of closeListeners) cb()
      })
      const mockPage = makeMockPage({})

      mocks.launchPersistentContext.mockResolvedValue({
        pages: () => [mockPage],
        newPage: vi.fn(),
        on: vi.fn((ev: string, cb: () => void) => {
          if (ev === "close") closeListeners.push(cb)
        }),
        close: closeMock,
      })

      let stopFlag = false
      let settled = false
      const loginPromise = playwrightMuse
        .login("/tmp/fake-profile", {
          maxMs: 600_000,
          pollMs: 1_000,
          shouldStop: async () => stopFlag,
        })
        .finally(() => {
          settled = true
        })

      // Allow goto and initial poll to run
      await vi.advanceTimersByTimeAsync(1_500)
      expect(settled).toBe(false)
      expect(closeMock).not.toHaveBeenCalled()

      // Simulate user clicking Cancel / worker shutting down
      stopFlag = true
      await vi.advanceTimersByTimeAsync(1_000)

      expect(settled).toBe(true)
      await loginPromise
      expect(closeMock).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it("resolves immediately when user closes the Chrome window manually", async () => {
    vi.useFakeTimers()
    try {
      const closeListeners: Array<() => void> = []
      const closeMock = vi.fn().mockResolvedValue(undefined)
      const mockPage = makeMockPage({})

      mocks.launchPersistentContext.mockResolvedValue({
        pages: () => [mockPage],
        newPage: vi.fn(),
        on: vi.fn((ev: string, cb: () => void) => {
          if (ev === "close") closeListeners.push(cb)
        }),
        close: closeMock,
      })

      const loginPromise = playwrightMuse.login("/tmp/fake-profile", {
        maxMs: 600_000,
        pollMs: 1_000,
        shouldStop: async () => false,
      })

      await vi.advanceTimersByTimeAsync(200)
      for (const cb of closeListeners) cb()
      await loginPromise

      expect(closeMock).not.toHaveBeenCalled()
      expect(mocks.launchPersistentContext).toHaveBeenCalledWith(
        "/tmp/fake-profile",
        expect.objectContaining({
          viewport: null,
          args: expect.arrayContaining([
            "--window-position=80,60",
            "--window-size=1200,800",
          ]),
        })
      )
    } finally {
      vi.useRealTimers()
    }
  })
})

describe("patchPage & playwrightMuse.check", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("compiles string arrow functions in both evaluate and waitForFunction", async () => {
    const rawEval = vi.fn().mockResolvedValue("eval-ok")
    const rawWait = vi.fn().mockResolvedValue("wait-ok")
    const fakePage = {
      evaluate: rawEval,
      waitForFunction: rawWait,
    } as unknown as import("playwright-core").Page

    patchPage(fakePage)

    await fakePage.evaluate("x => x + 1", 2)
    await fakePage.waitForFunction(CHAT_UI_JS, undefined, { timeout: 1000 })

    expect(typeof rawEval.mock.calls[0][0]).toBe("function")
    expect(rawEval.mock.calls[0][1]).toBe(2)
    expect(typeof rawWait.mock.calls[0][0]).toBe("function")
    expect(rawWait.mock.calls[0][0].toString()).toContain("hatch-chat-compose")
  })

  it("passes hidden Chrome args when hidden=true (default) and visible on-screen args when hidden=false", async () => {
    const closeMock = vi.fn().mockResolvedValue(undefined)
    const mockPage = makeMockPage({})
    mocks.launchPersistentContext.mockResolvedValue({
      pages: () => [mockPage],
      newPage: vi.fn(),
      close: closeMock,
    })

    const resDefault = await playwrightMuse.check("/tmp/fake-profile")
    expect(resDefault).toBe("ok")
    expect(mocks.launchPersistentContext).toHaveBeenLastCalledWith(
      "/tmp/fake-profile",
      expect.objectContaining({
        headless: true,
        viewport: { width: 1280, height: 800 },
        userAgent: expect.not.stringContaining("HeadlessChrome"),
        args: expect.arrayContaining(["--window-size=1280,800"]),
      })
    )

    const resVisible = await playwrightMuse.check("/tmp/fake-profile", {
      hidden: false,
    })
    expect(resVisible).toBe("ok")
    expect(mocks.launchPersistentContext).toHaveBeenLastCalledWith(
      "/tmp/fake-profile",
      expect.objectContaining({
        headless: false,
        viewport: null,
        args: expect.arrayContaining([
          "--window-position=80,60",
          "--window-size=1200,800",
        ]),
      })
    )
    expect(closeMock).toHaveBeenCalledTimes(2)
  })

  it("retries transient launch failure during check (e.g. SingletonLock releasing after login)", async () => {
    vi.useFakeTimers()
    try {
      const closeMock = vi.fn().mockResolvedValue(undefined)
      const mockPage = makeMockPage({})
      mocks.launchPersistentContext
        .mockRejectedValueOnce(new Error("SingletonLock held"))
        .mockResolvedValueOnce({
          pages: () => [mockPage],
          newPage: vi.fn(),
          close: closeMock,
        })

      const checkPromise = playwrightMuse.check("/tmp/fake-profile", { hidden: false })
      await vi.advanceTimersByTimeAsync(600)
      const res = await checkPromise

      expect(res).toBe("ok")
      expect(mocks.launchPersistentContext).toHaveBeenCalledTimes(2)
      expect(closeMock).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it("logs warning for non-timeout check failure and returns expired", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const closeMock = vi.fn().mockResolvedValue(undefined)
    const mockPage = makeMockPage({
      goto: vi.fn().mockRejectedValue(new Error("net::ERR_CONNECTION_RESET")),
    })
    mocks.launchPersistentContext.mockResolvedValue({
      pages: () => [mockPage],
      newPage: vi.fn(),
      close: closeMock,
    })

    try {
      const res = await playwrightMuse.check("/tmp/fake-profile", { hidden: false })
      expect(res).toBe("expired")
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("check failed"),
        expect.any(Error)
      )
      expect(closeMock).toHaveBeenCalledTimes(1)
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("returns expired quickly without waiting 30s when login pane remains visible", async () => {
    vi.useFakeTimers()
    try {
      const closeMock = vi.fn().mockResolvedValue(undefined)
      const mockPage = {
        goto: vi.fn().mockResolvedValue(undefined),
        // Never resolves chat UI during test timeout window
        waitForFunction: vi.fn(() => new Promise(() => {})),
        evaluate: vi.fn().mockResolvedValue(true),
        locator: vi.fn(),
      }
      mocks.launchPersistentContext.mockResolvedValue({
        pages: () => [mockPage],
        newPage: vi.fn(),
        close: closeMock,
      })

      let settled = false
      const checkPromise = playwrightMuse
        .check("/tmp/fake-profile", { hidden: false })
        .then((res) => {
          settled = true
          return res
        })

      await vi.advanceTimersByTimeAsync(2_600)
      expect(settled).toBe(true)
      await expect(checkPromise).resolves.toBe("expired")
      expect(closeMock).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
