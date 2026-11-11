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

import { playwrightMuse } from "./driver"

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
      if (fn === CHAT_UI_JS) {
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
    } finally {
      vi.useRealTimers()
    }
  })
})
