import { beforeEach, describe, expect, it, vi } from "vitest"

// Hoisted mocks for vitest
const {
  mockRequirePromptsAdminPage,
  mockPrisma,
  mockLaunchCrawlerInteractiveBrowser,
  mockCheckCrawlerProfileLocked,
  mockCheckCrawlerSourceUrl,
  mockResumeCrawlSourceRun,
} = vi.hoisted(() => ({
  mockRequirePromptsAdminPage: vi.fn(),
  mockPrisma: {
    crawlSourceRun: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    crawlBatch: {
      update: vi.fn(),
    },
    crawlEvent: {
      create: vi.fn().mockResolvedValue({ id: "evt-1" }),
    },
  },
  mockLaunchCrawlerInteractiveBrowser: vi.fn(),
  mockCheckCrawlerProfileLocked: vi.fn(),
  mockCheckCrawlerSourceUrl: vi.fn(),
  mockResumeCrawlSourceRun: vi.fn(),
}))

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}))

vi.mock("@/modules/prompts/access", () => ({
  requirePromptsAdminPage: () => mockRequirePromptsAdminPage(),
}))

vi.mock("@/server/db", () => ({
  prisma: mockPrisma,
}))

vi.mock("@/modules/prompts/jobs/crawler-browser", () => ({
  getSourceBrowserSupport: (key: string) => ({
    supported: key === "prompthero",
    sourceKey: key,
    reasonVi:
      key !== "prompthero"
        ? `Nguồn ${key} sử dụng HTTP client độc lập, không hỗ trợ browser profile.`
        : undefined,
  }),
  isSourceBrowserSupported: (key: string) => key === "prompthero",
  launchCrawlerInteractiveBrowser: (...args: unknown[]) =>
    mockLaunchCrawlerInteractiveBrowser(...args),
  checkCrawlerProfileLocked: (...args: unknown[]) =>
    mockCheckCrawlerProfileLocked(...args),
  checkCrawlerSourceUrl: (...args: unknown[]) =>
    mockCheckCrawlerSourceUrl(...args),
}))

vi.mock("@/modules/prompts/jobs/actions", () => ({
  createCrawlBatch: vi.fn(),
  cancelCrawlBatch: vi.fn(),
  retryFailedWorkItems: vi.fn(),
  resumeCrawlSourceRun: (...args: unknown[]) => mockResumeCrawlSourceRun(...args),
}))

import {
  checkSourceUrlAction,
  launchSourceLoginAction,
  openCrawlerBrowserForRunAction,
  openCrawlerBrowserForBatchAction,
  resumeCrawlRunAction,
  resumeCrawlBatchAction,
} from "./crawl-actions"

describe("Crawl Browser Actions: openCrawlerBrowserForRunAction", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequirePromptsAdminPage.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "admin",
      isAdmin: true,
    })
  })

  it("enforces admin authorization on the server", async () => {
    mockRequirePromptsAdminPage.mockRejectedValue(new Error("UNAUTHORIZED_ADMIN_REQUIRED"))

    const result = await openCrawlerBrowserForRunAction("run-123")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("UNAUTHORIZED_ADMIN_REQUIRED")
    }
    expect(mockPrisma.crawlSourceRun.findUnique).not.toHaveBeenCalled()
  })

  it("rejects when source run is not found", async () => {
    mockPrisma.crawlSourceRun.findUnique.mockResolvedValue(null)

    const result = await openCrawlerBrowserForRunAction("run-nonexistent")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toBe("CRAWL_SOURCE_RUN_NOT_FOUND")
    }
  })

  it("rejects when run is not in waiting_for_user status", async () => {
    mockPrisma.crawlSourceRun.findUnique.mockResolvedValue({
      id: "run-running",
      batchId: "batch-1",
      status: "running",
      source: { id: "src-ph", key: "prompthero", name: "PromptHero" },
    })

    const result = await openCrawlerBrowserForRunAction("run-running")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("RUN_NOT_WAITING_FOR_USER")
    }
  })

  it("rejects when source uses HTTP client and cannot share browser profile (meigen)", async () => {
    mockPrisma.crawlSourceRun.findUnique.mockResolvedValue({
      id: "run-meigen",
      batchId: "batch-1",
      status: "waiting_for_user",
      source: { id: "src-mg", key: "meigen", name: "MeiGen" },
    })

    const result = await openCrawlerBrowserForRunAction("run-meigen")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("HTTP client độc lập")
    }
    expect(mockLaunchCrawlerInteractiveBrowser).not.toHaveBeenCalled()
  })

  it("opens browser cleanly for verified supported source (prompthero)", async () => {
    mockPrisma.crawlSourceRun.findUnique.mockResolvedValue({
      id: "run-ph",
      batchId: "batch-1",
      status: "waiting_for_user",
      source: { id: "src-ph", key: "prompthero", name: "PromptHero" },
    })

    mockLaunchCrawlerInteractiveBrowser.mockResolvedValue({
      ok: true,
      sourceKey: "prompthero",
      profileSafeName: "prompthero",
      message: "Browser opened on host",
    })

    const result = await openCrawlerBrowserForRunAction("run-ph")
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data?.status).toBe("browser_opened")
      expect(result.data?.sourceKey).toBe("prompthero")
    }
    expect(mockLaunchCrawlerInteractiveBrowser).toHaveBeenCalledWith("prompthero")
    expect(mockPrisma.crawlEvent.create).toHaveBeenCalled()
  })

  it("returns clear error when profile is locked or Chrome is missing", async () => {
    mockPrisma.crawlSourceRun.findUnique.mockResolvedValue({
      id: "run-ph",
      batchId: "batch-1",
      status: "waiting_for_user",
      source: { id: "src-ph", key: "prompthero", name: "PromptHero" },
    })

    mockLaunchCrawlerInteractiveBrowser.mockResolvedValue({
      ok: false,
      error: "PROFILE_LOCKED",
      message: "Browser profile is already in use",
    })

    const result = await openCrawlerBrowserForRunAction("run-ph")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("PROFILE_LOCKED")
    }
  })
})

describe("Crawl Browser Actions: openCrawlerBrowserForBatchAction", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequirePromptsAdminPage.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "admin",
      isAdmin: true,
    })
  })

  it("rejects when no runs in batch are waiting_for_user", async () => {
    mockPrisma.crawlSourceRun.findMany.mockResolvedValue([])

    const result = await openCrawlerBrowserForBatchAction("batch-empty")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("NO_RUN_WAITING_FOR_USER")
    }
  })

  it("explains limitation when all waiting runs are HTTP-client-only", async () => {
    mockPrisma.crawlSourceRun.findMany.mockResolvedValue([
      {
        id: "run-mg",
        source: { id: "src-mg", key: "meigen", name: "MeiGen" },
      },
      {
        id: "run-ym",
        source: { id: "src-ym", key: "youmind", name: "YouMind" },
      },
    ])

    const result = await openCrawlerBrowserForBatchAction("batch-unsupported")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("SOURCE_NOT_SUPPORTING_BROWSER_PROFILE")
      expect(result.error).toContain("HTTP client độc lập")
    }
  })

  it("selects prompthero run when present among waiting runs", async () => {
    mockPrisma.crawlSourceRun.findMany.mockResolvedValue([
      {
        id: "run-mg",
        batchId: "batch-1",
        status: "waiting_for_user",
        source: { id: "src-mg", key: "meigen", name: "MeiGen" },
      },
      {
        id: "run-ph",
        batchId: "batch-1",
        status: "waiting_for_user",
        source: { id: "src-ph", key: "prompthero", name: "PromptHero" },
      },
    ])

    mockPrisma.crawlSourceRun.findUnique.mockResolvedValue({
      id: "run-ph",
      batchId: "batch-1",
      status: "waiting_for_user",
      source: { id: "src-ph", key: "prompthero", name: "PromptHero" },
    })

    mockLaunchCrawlerInteractiveBrowser.mockResolvedValue({
      ok: true,
      sourceKey: "prompthero",
      profileSafeName: "prompthero",
      message: "Opened",
    })

    const result = await openCrawlerBrowserForBatchAction("batch-1")
    expect(result.ok).toBe(true)
    expect(mockLaunchCrawlerInteractiveBrowser).toHaveBeenCalledWith("prompthero")
  })
})

describe("Crawl Resume Actions: resumeCrawlRunAction & resumeCrawlBatchAction", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequirePromptsAdminPage.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "admin",
      isAdmin: true,
    })
  })

  it("blocks resume when browser window is still open and profile is locked", async () => {
    mockPrisma.crawlSourceRun.findUnique.mockResolvedValue({
      id: "run-ph",
      batchId: "batch-1",
      status: "waiting_for_user",
      source: { id: "src-ph", key: "prompthero", name: "PromptHero" },
    })

    mockCheckCrawlerProfileLocked.mockResolvedValue(true) // Still locked!

    const result = await resumeCrawlRunAction("run-ph")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("PROFILE_STILL_LOCKED")
      expect(result.error).toContain("Cửa sổ trình duyệt vẫn đang mở")
    }
    expect(mockResumeCrawlSourceRun).not.toHaveBeenCalled()
  })

  it("resumes run successfully when profile is closed/unlocked without false claim of auth success", async () => {
    mockPrisma.crawlSourceRun.findUnique.mockResolvedValue({
      id: "run-ph",
      batchId: "batch-1",
      status: "waiting_for_user",
      source: { id: "src-ph", key: "prompthero", name: "PromptHero" },
    })

    mockCheckCrawlerProfileLocked.mockResolvedValue(false) // Unlocked!
    mockResumeCrawlSourceRun.mockResolvedValue({
      sourceRunId: "run-ph",
      batchId: "batch-1",
      status: "queued",
    })

    const result = await resumeCrawlRunAction("run-ph")
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data?.status).toBe("queued")
      // Does not falsely assert auth succeeded, but states re-queued for worker
      expect(result.data?.message).toContain("Đã đưa đợt crawl trở lại hàng đợi")
      expect(result.data?.message).not.toContain("xác thực thành công")
    }
    expect(mockResumeCrawlSourceRun).toHaveBeenCalledWith(
      expect.anything(),
      "run-ph",
      "admin-1"
    )
  })

  it("resumes entire batch of waiting runs when profiles are unlocked", async () => {
    mockPrisma.crawlSourceRun.findMany.mockResolvedValue([
      {
        id: "run-ph",
        batchId: "batch-1",
        status: "waiting_for_user",
        source: { id: "src-ph", key: "prompthero", name: "PromptHero" },
      },
    ])

    mockCheckCrawlerProfileLocked.mockResolvedValue(false)
    mockResumeCrawlSourceRun.mockResolvedValue({
      sourceRunId: "run-ph",
      batchId: "batch-1",
      status: "queued",
    })

    const result = await resumeCrawlBatchAction("batch-1")
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data?.resumedCount).toBe(1)
      expect(result.data?.message).toContain("Đã đưa 1 tiến trình crawl trở lại hàng đợi")
    }
  })
})

describe("launchSourceLoginAction", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequirePromptsAdminPage.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "admin",
      isAdmin: true,
    })
  })

  it("enforces admin authorization", async () => {
    mockRequirePromptsAdminPage.mockRejectedValue(new Error("UNAUTHORIZED_ADMIN_REQUIRED"))

    const result = await launchSourceLoginAction("prompthero")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("UNAUTHORIZED_ADMIN_REQUIRED")
    }
    expect(mockLaunchCrawlerInteractiveBrowser).not.toHaveBeenCalled()
  })

  it("rejects unsupported sources with informative explanation", async () => {
    const result = await launchSourceLoginAction("meigen")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("SOURCE_NOT_SUPPORTING_BROWSER_PROFILE")
      expect(result.error).toContain("HTTP client độc lập")
    }
    expect(mockLaunchCrawlerInteractiveBrowser).not.toHaveBeenCalled()
  })

  it("launches interactive browser for supported source prompthero", async () => {
    mockLaunchCrawlerInteractiveBrowser.mockResolvedValue({
      ok: true,
      sourceKey: "prompthero",
      profileSafeName: "prompthero",
      message: "Đã mở trình duyệt Chrome với profile riêng.",
    })

    const result = await launchSourceLoginAction("prompthero")
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data?.sourceKey).toBe("prompthero")
      expect(result.data?.message).toContain("Đã mở trình duyệt Chrome")
    }
    expect(mockLaunchCrawlerInteractiveBrowser).toHaveBeenCalledWith("prompthero")
  })

  it("returns sanitized error message when browser launch fails", async () => {
    mockLaunchCrawlerInteractiveBrowser.mockResolvedValue({
      ok: false,
      error: "LAUNCH_FAILED",
      message: "Không thể khởi chạy trình duyệt trên máy chủ.",
    })

    const result = await launchSourceLoginAction("prompthero")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("LAUNCH_FAILED")
      expect(result.error).toContain("Không thể khởi chạy")
    }
  })
})

describe("checkSourceUrlAction", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequirePromptsAdminPage.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "admin",
      isAdmin: true,
    })
  })

  it("enforces admin authorization", async () => {
    mockRequirePromptsAdminPage.mockRejectedValue(new Error("UNAUTHORIZED_ADMIN_REQUIRED"))

    const result = await checkSourceUrlAction("prompthero")
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("UNAUTHORIZED_ADMIN_REQUIRED")
    }
    expect(mockCheckCrawlerSourceUrl).not.toHaveBeenCalled()
  })

  it("calls checkCrawlerSourceUrl with fixed source key without taking arbitrary URL", async () => {
    mockCheckCrawlerSourceUrl.mockResolvedValue({
      status: "accessible",
      sourceKey: "prompthero",
      code: "ACCESSIBLE",
      statusCode: 200,
      finalUrl: "https://prompthero.com",
      message: "Vào được URL nguồn thành công bằng browser profile.",
    })

    const result = await checkSourceUrlAction("prompthero")
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data?.status).toBe("accessible")
      expect(result.data?.code).toBe("ACCESSIBLE")
    }
    expect(mockCheckCrawlerSourceUrl).toHaveBeenCalledWith("prompthero")
  })

  it("propagates unsupported source status without misleading results", async () => {
    mockCheckCrawlerSourceUrl.mockResolvedValue({
      status: "unsupported",
      sourceKey: "meigen",
      code: "SOURCE_NOT_SUPPORTING_BROWSER_PROFILE",
      message: "Nguồn meigen sử dụng HTTP client độc lập, không hỗ trợ browser profile.",
    })

    const result = await checkSourceUrlAction("meigen")
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data?.status).toBe("unsupported")
      expect(result.data?.code).toBe("SOURCE_NOT_SUPPORTING_BROWSER_PROFILE")
      expect(result.data?.message).toContain("HTTP client độc lập")
    }
  })
})
