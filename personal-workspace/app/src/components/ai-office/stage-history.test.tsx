import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import {
  StageHistory,
  formatDuration,
  formatLatestAttemptLine,
  middleTruncate,
  resolveAttemptStatus,
  sortAttemptsNewestFirst,
} from "./stage-history"
import type { StageAttemptsLabels } from "./stage-attempts"
import type { AgentRunAttempt, StageAttemptsResult } from "@/modules/ai-office/agent-run-files"
import { dictionaries } from "@/lib/i18n"

const labels: StageAttemptsLabels = {
  empty: "Stage này chưa chạy",
  loading: "Đang tải...",
  error: "Không thể tải lịch sử chạy",
  modelUnknown: "không rõ",
  noSkills: "chưa ghi nhận",
  inputBtn: "Input",
  outputBtn: "Output",
  logBtn: "Log",
}

const attempt1: AgentRunAttempt = {
  id: "run-1",
  attempt: 1,
  status: "failed",
  cli: "claude",
  role: "coder",
  model: "claude-opus-4",
  effort: "high",
  startedAt: "2026-11-28T10:00:00.000Z",
  endedAt: "2026-11-28T10:01:15.000Z",
  durationMs: 75000,
  exitCode: 1,
  errorKind: "CLI_ERROR",
  reason: "Tests failed in public catalog",
  skills: ["tdd"],
  inputTokens: 1000,
  outputTokens: 300,
  cachedTokens: 200,
  costUsd: 0.015,
  files: {
    prompt: false,
    outputs: [],
    stdout: false,
    stderr: true,
  },
  events: [],
  summary: {
    files: [
      { path: "mekong-contractors/app/src/modules/public-catalog/domain.ts", status: "modified" },
      { path: "mekong-contractors/app/src/modules/public-catalog/new-helper.ts", status: "added" },
      { path: "mekong-contractors/app/src/modules/public-catalog/legacy.ts", status: "deleted" },
    ],
    commands: [
      { command: "npm run typecheck", exitCode: 0 },
      { command: "npm test", exitCode: 1 },
    ],
    tests: { passed: 12, failed: 1 },
    failures: [
      {
        name: "domain.test.ts > validates slug",
        message: "AssertionError: expected false to be true\n    at line 42",
      },
    ],
    verdict: "changes",
    findings: [
      {
        file: "mekong-contractors/app/src/modules/public-catalog/domain.ts",
        problem: "Missing slug validation",
        fix: "Reject uppercase characters",
      },
    ],
  },
}

const attempt2: AgentRunAttempt = {
  id: "run-2",
  attempt: 2,
  status: "cancelled",
  cli: "codex",
  role: "coder",
  model: "gpt-5",
  effort: "medium",
  startedAt: "2026-11-28T10:05:00.000Z",
  endedAt: "2026-11-28T10:05:20.000Z",
  durationMs: 20000,
  exitCode: 130,
  errorKind: null,
  reason: "Cancelled by user",
  skills: [],
  inputTokens: 400,
  outputTokens: 50,
  cachedTokens: 0,
  costUsd: null,
  files: {
    prompt: true,
    outputs: ["final-message.txt"],
    stdout: true,
    stderr: false,
  },
  events: [],
}

const attempt3: AgentRunAttempt = {
  id: "run-3",
  attempt: 3,
  status: "succeeded",
  cli: "claude",
  role: "coder",
  model: "claude-sonnet-4",
  effort: "high",
  startedAt: "2026-11-28T10:10:00.000Z",
  endedAt: "2026-11-28T10:10:54.000Z",
  durationMs: 54000,
  exitCode: 0,
  errorKind: null,
  reason: null,
  skills: ["ui-ux-pro-max", "vercel-react-best-practices"],
  inputTokens: 2500,
  outputTokens: 900,
  cachedTokens: 500,
  costUsd: 0.032,
  files: {
    prompt: true,
    outputs: ["final-review.md"],
    stdout: true,
    stderr: false,
  },
  events: [],
  summary: {
    files: Array.from({ length: 8 }, (_, idx) => ({
      path: `mekong-contractors/app/src/modules/public-catalog/file-${idx + 1}.ts`,
      status: "modified",
    })),
    commands: [{ command: "npm test", exitCode: 0 }],
    tests: { passed: 138, failed: 0 },
    failures: [],
    verdict: "approve",
    findings: [],
  },
}

const sampleData: StageAttemptsResult = {
  attempts: [attempt1, attempt2, attempt3],
  totals: {
    runs: 3,
    inputTokens: 3900,
    outputTokens: 1250,
    cachedTokens: 700,
    costUsd: 0.047,
  },
}

describe("StageHistory helpers", () => {
  it("formats duration, latest attempt line, and middle-truncated directories", () => {
    expect(formatDuration(54000)).toBe("54s")
    expect(formatDuration(134000)).toBe("2m 14s")
    expect(formatDuration(null)).toBe("-")

    expect(formatLatestAttemptLine(attempt3)).toBe("Lần chạy #3 · Thành công · 54s")
    expect(formatLatestAttemptLine(attempt1)).toBe("Lần chạy #1 · Lỗi · 1m 15s")
    expect(formatLatestAttemptLine({ ...attempt2, durationMs: null })).toBe(
      "Lần chạy #2 · Đã hủy"
    )
    expect(resolveAttemptStatus("running").label).toBe("Đang chạy")

    const longDir = "mekong-contractors/app/src/modules/public-catalog"
    const truncated = middleTruncate(longDir, 34)
    expect(truncated.length).toBeLessThanOrEqual(34)
    expect(truncated).toContain("…")
    expect(truncated.startsWith("mekong-")).toBe(true)
    expect(truncated.endsWith("public-catalog")).toBe(true)
    expect(middleTruncate("src/lib", 34)).toBe("src/lib")
  })

  it("sorts attempts newest first with deterministic fallback numbers", () => {
    const sorted = sortAttemptsNewestFirst([attempt1, attempt2, attempt3])
    expect(sorted.map((item) => item.attempt.id)).toEqual(["run-3", "run-2", "run-1"])
  })
})

describe("StageHistory", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("renders header with stage label, count, totals, filter when failed attempts exist, and responsive grid with full-width latest card", () => {
    const html = renderToString(
      <StageHistory
        contextId="task-1"
        contextKind="task"
        stage="implementation"
        stageLabel="Triển khai code"
        labels={labels}
        initialData={sampleData}
      />
    )

    // Header
    expect(html).toContain("Lịch sử chạy · Triển khai code")
    expect(html).toContain('data-testid="stage-history-count"')
    expect(html).toContain(">3<")
    expect(html).toContain('data-testid="stage-history-totals"')
    expect(html).toContain("3 lần chạy")
    expect(html).toContain("3,900 in / 1,250 out")
    expect(html).toContain("$0.0470")

    // Filter shown because attempt1 failed
    expect(html).toContain('data-testid="stage-history-filter-all"')
    expect(html).toContain('data-testid="stage-history-filter-failed"')
    expect(html).toContain("Tất cả")
    expect(html).toContain("Lỗi")

    // Responsive grid: 1 col below 1024px, 2 cols at 1280px+ (xl)
    expect(html).toContain('data-testid="stage-history-grid"')
    expect(html).toContain("grid-cols-1")
    expect(html).toContain("xl:grid-cols-2")

    // Newest first ordering: run-3, run-2, run-1
    const idx3 = html.indexOf('data-testid="stage-history-card-run-3"')
    const idx2 = html.indexOf('data-testid="stage-history-card-run-2"')
    const idx1 = html.indexOf('data-testid="stage-history-card-run-1"')
    expect(idx3).toBeGreaterThan(-1)
    expect(idx2).toBeGreaterThan(idx3)
    expect(idx1).toBeGreaterThan(idx2)

    // Only latest card spans full width on xl
    const card3Tag = html.match(/<article[^>]*data-testid="stage-history-card-run-3"[^>]*>/)?.[0] ?? ""
    const card2Tag = html.match(/<article[^>]*data-testid="stage-history-card-run-2"[^>]*>/)?.[0] ?? ""
    expect(card3Tag).toContain("xl:col-span-2")
    expect(card3Tag).toContain("border-l-emerald-600")
    expect(card2Tag).not.toContain("xl:col-span-2")
    expect(card2Tag).toContain("border-l-slate-400")

    // Status chips with icons
    expect(html).toContain("Thành công")
    expect(html).toContain("Đã hủy")
    expect(html).toContain("claude-sonnet-4")
    expect(html).toContain("54s")
  })

  it("hides filter buttons when there are no failed attempts", () => {
    const passingOnly: StageAttemptsResult = {
      attempts: [attempt3],
      totals: {
        runs: 1,
        inputTokens: 2500,
        outputTokens: 900,
        cachedTokens: 500,
        costUsd: 0.032,
      },
    }

    const html = renderToString(
      <StageHistory
        contextId="task-1"
        contextKind="task"
        stage="implementation"
        stageLabel="Triển khai code"
        labels={labels}
        initialData={passingOnly}
      />
    )

    expect(html).not.toContain('data-testid="stage-history-filter-all"')
    expect(html).not.toContain('data-testid="stage-history-filter-failed"')
  })

  it("renders three labelled sections, pass/fail bar, failing tests, commands, grouped files with middle-truncated directory & +N expand, and review findings", () => {
    const html = renderToString(
      <StageHistory
        contextId="task-1"
        contextKind="task"
        stage="implementation"
        stageLabel="Triển khai code"
        labels={labels}
        initialData={sampleData}
      />
    )

    // Section 1: Kết quả kiểm tra (pass/fail bar, failures, command chips with exit code)
    expect(html).toContain("Kết quả kiểm tra")
    expect(html).toContain("138 pass")
    expect(html).toContain("0 fail")
    expect(html).toContain('data-testid="history-tests-bar-run-3"')
    expect(html).toContain("12 pass")
    expect(html).toContain("1 fail")
    expect(html).toContain("domain.test.ts &gt; validates slug")
    expect(html).toContain("AssertionError: expected false to be true")
    const failuresListHtml =
      html.match(/<ul[^>]*data-testid="history-failures-run-1"[^>]*>[\s\S]*?<\/ul>/)?.[0] ?? ""
    expect(failuresListHtml).toContain('title="domain.test.ts &gt; validates slug')
    expect(failuresListHtml).not.toContain(">at line 42<")
    expect(failuresListHtml).not.toMatch(/>[^<]*at line 42[^<]*</)
    expect(html).toContain("npm run typecheck")
    expect(html).toContain("(exit 0)")
    expect(html).toContain("(exit 1)")

    // Section 2: File đã sửa (grouped with counts, bold file name, middle-truncated dir + title tooltip, max 6 per group + +N file)
    expect(html).toContain("File đã sửa")
    expect(html).toContain("Thêm (1)")
    expect(html).toContain("Sửa (1)")
    expect(html).toContain("Xóa (1)")
    expect(html).toContain('title="mekong-contractors/app/src/modules/public-catalog/domain.ts"')
    expect(html).toContain(">domain.ts<")
    expect(html).toContain(middleTruncate("mekong-contractors/app/src/modules/public-catalog"))

    // attempt3 has 8 modified files -> shows 6 and "+2 file"
    expect(html).toContain("Sửa (8)")
    expect(html).toContain("file-6.ts")
    expect(html).not.toContain("file-7.ts")
    expect(html).toContain('data-testid="btn-expand-files-run-3-modified"')
    expect(html).toContain("+2 file")

    // Section 3: Nhận xét (verdict chip + File/Problem/Fix rows)
    expect(html).toContain("Nhận xét")
    expect(html).toContain('data-testid="history-verdict-run-1"')
    expect(html).toContain("Cần sửa")
    expect(html).toContain('data-testid="history-verdict-run-3"')
    expect(html).toContain("Đạt")
    expect(html).toContain("File:")
    expect(html).toContain("Problem:")
    expect(html).toContain("Missing slug validation")
    expect(html).toContain("Fix:")
    expect(html).toContain("Reject uppercase characters")

    // Empty sections omitted for attempt2 (no summary)
    expect(html).not.toContain('data-testid="history-tests-run-2"')
    expect(html).not.toContain('data-testid="history-files-run-2"')
    expect(html).not.toContain('data-testid="history-review-run-2"')
  })

  it("renders Input/Output/Log buttons with disabled states and Chi tiết kỹ thuật disclosure", () => {
    const html = renderToString(
      <StageHistory
        contextId="task-1"
        contextKind="task"
        stage="implementation"
        stageLabel="Triển khai code"
        labels={labels}
        initialData={{ attempts: [attempt1, attempt3], totals: sampleData.totals }}
      />
    )

    const btn1Input = html.match(/<button[^>]*data-testid="btn-input-run-1"[^>]*>/)?.[0] ?? ""
    const btn1Output = html.match(/<button[^>]*data-testid="btn-output-run-1"[^>]*>/)?.[0] ?? ""
    const btn3Input = html.match(/<button[^>]*data-testid="btn-input-run-3"[^>]*>/)?.[0] ?? ""
    expect(btn1Input).toMatch(/\sdisabled(?=[ =>])/)
    expect(btn1Output).toMatch(/\sdisabled(?=[ =>])/)
    expect(btn3Input).not.toMatch(/\sdisabled(?=[ =>])/)

    expect(html).toContain("Chi tiết kỹ thuật")
    expect(html).toContain("claude-sonnet-4")
    expect(html).toContain("high")
    expect(html).toContain("ui-ux-pro-max, vercel-react-best-practices")
    expect(html).toContain("2,500 in / 900 out / 500 cached")
    expect(html).toContain("CLI_ERROR")
    expect(html).toContain("Tests failed in public catalog")
  })

  it("renders loading skeleton when initialData is omitted and empty state when attempts is empty", () => {
    const loadingHtml = renderToString(
      <StageHistory
        contextId="task-1"
        contextKind="task"
        stage="implementation"
        stageLabel="Triển khai code"
        labels={labels}
      />
    )
    expect(loadingHtml).toContain('data-testid="stage-history-loading"')
    expect(loadingHtml).toContain("motion-reduce:animate-none")

    const emptyHtml = renderToString(
      <StageHistory
        contextId="task-1"
        contextKind="task"
        stage="implementation"
        stageLabel="Triển khai code"
        labels={labels}
        initialData={{
          attempts: [],
          totals: {
            runs: 0,
            inputTokens: 0,
            outputTokens: 0,
            cachedTokens: 0,
            costUsd: null,
          },
        }}
      />
    )
    expect(emptyHtml).toContain('data-testid="stage-history-empty"')
    expect(emptyHtml).toContain("Stage này chưa chạy")
    expect(emptyHtml).not.toContain('data-testid="stage-history-totals"')
  })

  it("renders running status chip with reduced-motion-safe spinner", () => {
    const runningAttempt: AgentRunAttempt = {
      ...attempt3,
      id: "run-running",
      attempt: 4,
      status: "running",
      durationMs: null,
      endedAt: null,
    }
    const html = renderToString(
      <StageHistory
        contextId="task-1"
        contextKind="task"
        stage="implementation"
        stageLabel="Triển khai code"
        labels={labels}
        initialData={{
          attempts: [runningAttempt],
          totals: {
            runs: 1,
            inputTokens: 100,
            outputTokens: 20,
            cachedTokens: 0,
            costUsd: null,
          },
        }}
      />
    )
    expect(html).toContain("Đang chạy")
    expect(html).toContain("border-l-teal-600")
    expect(html).toContain("motion-reduce:animate-none")
  })

  it("renders with English dictionary labels without any Vietnamese diacritics", () => {
    const html = renderToString(
      <StageHistory
        contextId="task-1"
        contextKind="task"
        stage="implementation"
        stageLabel="Implementation"
        labels={dictionaries.en.aiOffice.mission.panel.stageAttempts}
        initialData={sampleData}
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("Run history · Implementation")
    expect(html).toContain("3 runs")
    expect(html).toContain("Test results")
    expect(html).toContain("Changed files")
    expect(html).toContain("Review")
    expect(html).toContain("Technical details")
    expect(html).toContain("Succeeded")
    expect(html).toContain("Failed")
    expect(html).toContain("Cancelled")
    expect(html).not.toMatch(/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/)
  })

  it("renders with Vietnamese dictionary labels without English defaults", () => {
    const html = renderToString(
      <StageHistory
        contextId="task-1"
        contextKind="task"
        stage="implementation"
        stageLabel="Triển khai code"
        labels={dictionaries.vi.aiOffice.mission.panel.stageAttempts}
        initialData={sampleData}
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("Lịch sử chạy · Triển khai code")
    expect(html).toContain("Kết quả kiểm tra")
    expect(html).toContain("File đã sửa")
    expect(html).toContain("Nhận xét")
    expect(html).toContain("Chi tiết kỹ thuật")
    for (const forbidden of [
      "Stage details",
      "Run history",
      "Totals",
      "Needs you",
      "Failed",
      "Work &amp; Tasks",
      "Test results",
      "Changed files",
      "Technical details",
    ]) {
      expect(html).not.toContain(forbidden)
    }
  })
})
