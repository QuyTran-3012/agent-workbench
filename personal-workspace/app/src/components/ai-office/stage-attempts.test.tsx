import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import {
  StageAttempts,
  fetchStageAttempts,
  type StageAttemptsLabels,
} from "./stage-attempts"
import type { AgentRunAttempt, StageAttemptsResult } from "@/modules/ai-office/agent-run-files"

const labels: StageAttemptsLabels = {
  title: "Lịch sử lần chạy",
  empty: "Chưa có lần chạy nào",
  loading: "Đang tải...",
  error: "Lỗi tải danh sách lần chạy",
  totals: "Tổng cộng",
  inputBtn: "Input",
  outputBtn: "Output",
  logBtn: "Log",
  truncatedNotice: "(đã cắt, chỉ hiện phần cuối)",
  noLogs: "không có log cho lần chạy này",
  timelineTab: "Diễn biến",
}

const sampleData: StageAttemptsResult = {
  attempts: [
    {
      id: "run-1",
      attempt: 1,
      status: "completed",
      cli: "claude",
      role: "coder",
      startedAt: "2026-11-24T10:00:00.000Z",
      endedAt: "2026-11-24T10:02:14.000Z",
      durationMs: 134000, // 2m 14s
      exitCode: 0,
      errorKind: null,
      reason: null,
      skills: [],
      inputTokens: 1200,
      outputTokens: 450,
      cachedTokens: 100,
      costUsd: 0.0123,
      files: {
        prompt: true,
        outputs: ["final-message.txt", "final-review.md"],
        stdout: true,
        stderr: false,
      },
      events: [
        {
          type: "run.started",
          createdAt: "2026-11-24T10:00:00.000Z",
          message: null,
        },
        {
          type: "run.completed",
          createdAt: "2026-11-24T10:02:14.000Z",
          message: "All tests passing",
        },
      ],
    },
    {
      id: "run-2",
      attempt: 2,
      status: "failed",
      cli: "claude",
      role: "coder",
      startedAt: "2026-11-24T10:05:00.000Z",
      endedAt: "2026-11-24T10:05:30.000Z",
      durationMs: 30000,
      exitCode: 1,
      errorKind: "CLI_ERROR",
      reason: "Unexpected token in generated code",
      skills: [],
      inputTokens: 500,
      outputTokens: 100,
      cachedTokens: 50,
      costUsd: 0.002,
      files: {
        prompt: false, // Input should be disabled
        outputs: [], // Output should be disabled
        stdout: false,
        stderr: true,
      },
      events: [
        {
          type: "run.failed",
          createdAt: "2026-11-24T10:05:30.000Z",
          message: "Unexpected token in generated code",
        },
      ],
    },
  ],
  totals: {
    runs: 2,
    inputTokens: 1700,
    outputTokens: 550,
    cachedTokens: 150,
    costUsd: 0.0143,
  },
}

describe("StageAttempts", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("fetches stage attempts from API and handles task vs request context", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, data: sampleData }),
    })
    globalThis.fetch = mockFetch as unknown as typeof fetch

    const taskResult = await fetchStageAttempts("task-101", "task", "implementation")
    expect(mockFetch).toHaveBeenCalledWith(
      "/api/ai-office/agent-runs?taskId=task-101&stage=implementation"
    )
    expect(taskResult.attempts.length).toBe(2)

    const reqResult = await fetchStageAttempts("req-202", "request", "planning")
    expect(mockFetch).toHaveBeenCalledWith(
      "/api/ai-office/agent-runs?requestId=req-202&stage=planning"
    )
    expect(reqResult.totals.runs).toBe(2)
  })

  it("renders rows and totals from a mocked fetch; Input is disabled when files.prompt is false", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, data: sampleData }),
    })
    globalThis.fetch = mockFetch as unknown as typeof fetch

    const fetchedData = await fetchStageAttempts("task-101", "task", "implementation")

    const html = renderToString(
      <StageAttempts
        contextId="task-101"
        contextKind="task"
        stage="implementation"
        labels={labels}
        initialData={fetchedData}
      />
    )

    // Both attempts are rendered, newest first (run-2 before run-1)
    const run2Idx = html.indexOf('data-testid="attempt-row-run-2"')
    const run1Idx = html.indexOf('data-testid="attempt-row-run-1"')
    expect(run2Idx).toBeGreaterThan(-1)
    expect(run1Idx).toBeGreaterThan(-1)
    expect(run2Idx).toBeLessThan(run1Idx)

    // Check row 2 rendered with errorKind + reason
    expect(html).toContain("#2")
    expect(html).toContain("failed")
    expect(html).toContain("30s")
    expect(html).toContain("CLI_ERROR: Unexpected token in generated code")

    // Row 2 input button is disabled (files.prompt is false)
    const btn2InputMatch = html.match(/<button[^>]*data-testid="btn-input-run-2"[^>]*>/)
    expect(btn2InputMatch).not.toBeNull()
    expect(btn2InputMatch![0]).toMatch(/\sdisabled(?=[ =>])/)

    // Row 2 output button is disabled (files.outputs is empty)
    const btn2OutputMatch = html.match(/<button[^>]*data-testid="btn-output-run-2"[^>]*>/)
    expect(btn2OutputMatch).not.toBeNull()
    expect(btn2OutputMatch![0]).toMatch(/\sdisabled(?=[ =>])/)

    // Row 1 input & output buttons are enabled
    const btn1InputMatch = html.match(/<button[^>]*data-testid="btn-input-run-1"[^>]*>/)
    expect(btn1InputMatch).not.toBeNull()
    expect(btn1InputMatch![0]).not.toMatch(/\sdisabled(?=[ =>])/)

    // Check totals row
    expect(html).toContain("data-testid=\"stage-attempts-totals\"")
    expect(html).toContain("Tổng cộng")
    expect(html).toContain("2 lần chạy")
    expect(html).toContain("1,700 in / 550 out / 150 cached")
    expect(html).toContain("$0.0143")
  })

  it("shows the first attempt's details and its skills when it is the only one", () => {
    const first = { ...sampleData.attempts[0], skills: ["superpowers:test-driven-development", "ponytail-review"] }
    const html = renderToString(
      <StageAttempts
        contextId="task-101"
        contextKind="task"
        stage="implementation"
        labels={labels}
        initialData={{ attempts: [first], totals: sampleData.totals }}
      />
    )
    // Check row 1 rendered
    expect(html).toContain("#1")
    expect(html).toContain("claude")
    expect(html).toContain("completed")
    expect(html).toContain("2m 14s")
    expect(html).toContain("1,200 in / 450 out / 100 cached")
    expect(html).toContain("$0.0123")
    expect(html).toContain("Exit 0")

    // Row 1 input button is enabled (has files.prompt: true)
    const btn1Match = html.match(/<button[^>]*data-testid="btn-input-run-1"[^>]*>/)
    expect(btn1Match).not.toBeNull()
    expect(btn1Match![0]).not.toMatch(/\sdisabled(?=[ =>])/)

    expect(html).toContain("superpowers:test-driven-development, ponytail-review")
  })

  it("says skills are not recorded for runs without any", () => {
    const html = renderToString(
      <StageAttempts
        contextId="task-101"
        contextKind="task"
        stage="implementation"
        labels={labels}
        initialData={sampleData}
      />
    )
    expect(html).toContain("chưa ghi nhận")
  })

  it("renders model and effort in attempt-model-<id> or không rõ when model is null", () => {
    const attemptWithModel: AgentRunAttempt = {
      ...sampleData.attempts[0],
      id: "run-model",
      model: "claude-opus-5-5",
      effort: "high",
    }
    const attemptWithoutModel: AgentRunAttempt = {
      ...sampleData.attempts[0],
      id: "run-nomodel",
      model: null,
      effort: null,
    }

    const htmlWithModel = renderToString(
      <StageAttempts
        contextId="task-101"
        contextKind="task"
        stage="implementation"
        labels={labels}
        initialData={{ attempts: [attemptWithModel], totals: sampleData.totals }}
      />
    )
    expect(htmlWithModel).toContain('data-testid="attempt-model-run-model"')
    expect(htmlWithModel).toContain("claude-opus-5-5 · high")

    const htmlWithoutModel = renderToString(
      <StageAttempts
        contextId="task-101"
        contextKind="task"
        stage="implementation"
        labels={labels}
        initialData={{ attempts: [attemptWithoutModel], totals: sampleData.totals }}
      />
    )
    expect(htmlWithoutModel).toContain('data-testid="attempt-model-run-nomodel"')
    expect(htmlWithoutModel).toContain("không rõ")
  })

  it("renders single empty line when list is empty", () => {
    const emptyData: StageAttemptsResult = {
      attempts: [],
      totals: {
        runs: 0,
        inputTokens: 0,
        outputTokens: 0,
        cachedTokens: 0,
        costUsd: null,
      },
    }

    const html = renderToString(
      <StageAttempts
        contextId="task-101"
        contextKind="task"
        stage="implementation"
        labels={labels}
        initialData={emptyData}
      />
    )

    expect(html).toContain("Chưa có lần chạy nào")
    expect(html).not.toContain("data-testid=\"stage-attempts-totals\"")
  })

  it("renders Kết quả summary block above buttons, failed things first, max 8 files with +N file, and collapses technical details", () => {
    const tenFiles = Array.from({ length: 10 }, (_, i) => ({
      path: `src/file-${i + 1}.ts`,
      status: i === 0 ? "added" : "modified",
    }))
    const attemptWithSummary: AgentRunAttempt = {
      ...sampleData.attempts[0],
      id: "run-summary",
      summary: {
        files: tenFiles,
        commands: [
          { command: "npm run lint", exitCode: 0 },
          { command: "npm test", exitCode: 1 },
        ],
        tests: { passed: 12, failed: 1 },
        failures: [
          {
            name: "smoke.test.ts > HomePage",
            message: "AssertionError: expected undefined to be 'Home'\nStack trace line",
          },
        ],
        verdict: "changes",
        findings: [
          {
            file: "src/file-1.ts",
            problem: "Missing input validation",
            fix: "Validate with zod",
          },
        ],
      },
    }

    const html = renderToString(
      <StageAttempts
        contextId="task-101"
        contextKind="task"
        stage="verification"
        labels={labels}
        initialData={{ attempts: [attemptWithSummary], totals: sampleData.totals }}
      />
    )

    // Kết quả appears above buttons, and Chi tiết kỹ thuật wraps tokens/cost/exit
    const summaryIdx = html.indexOf('data-testid="attempt-summary-run-summary"')
    const inputBtnIdx = html.indexOf('data-testid="btn-input-run-summary"')
    const techDetailsIdx = html.indexOf('data-testid="attempt-tech-details-run-summary"')
    expect(summaryIdx).toBeGreaterThan(-1)
    expect(inputBtnIdx).toBeGreaterThan(summaryIdx)
    expect(techDetailsIdx).toBeGreaterThan(inputBtnIdx)
    expect(html).toContain("Kết quả")
    expect(html).toContain("Chi tiết kỹ thuật")

    // Failed things appear before passing tests and files
    const failuresIdx = html.indexOf('data-testid="attempt-failures-run-summary"')
    const failedCmdsIdx = html.indexOf('data-testid="attempt-failed-commands-run-summary"')
    const testsCmdsIdx = html.indexOf('data-testid="attempt-tests-commands-run-summary"')
    const findingsIdx = html.indexOf('data-testid="attempt-findings-run-summary"')
    const filesIdx = html.indexOf('data-testid="attempt-files-run-summary"')
    expect(failuresIdx).toBeLessThan(failedCmdsIdx)
    expect(failedCmdsIdx).toBeLessThan(testsCmdsIdx)
    expect(testsCmdsIdx).toBeLessThan(findingsIdx)
    expect(findingsIdx).toBeLessThan(filesIdx)

    // Failure shows test name + first line only
    expect(html).toContain("smoke.test.ts &gt; HomePage: AssertionError: expected undefined to be &#x27;Home&#x27;")
    // Tests line shows 12 pass · 1 fail
    expect(html).toContain("12 pass")
    expect(html).toContain("1 fail")
    // Verdict & findings
    expect(html).toContain('data-testid="attempt-verdict-run-summary"')
    expect(html).toContain("changes")
    expect(html).toContain("Missing input validation")
    expect(html).toContain("Sửa: Validate with zod")
    // Max 8 files shown + "+2 file" expand button
    expect(html).toContain("src/file-8.ts")
    expect(html).not.toContain("src/file-9.ts")
    expect(html).toContain("+2 file")
  })

  it("omits Kết quả block when summary is empty", () => {
    const emptySummaryAttempt: AgentRunAttempt = {
      ...sampleData.attempts[0],
      id: "run-empty-summary",
      summary: {
        files: [],
        commands: [],
        tests: { passed: null, failed: null },
        failures: [],
        verdict: null,
        findings: [],
      },
    }

    const html = renderToString(
      <StageAttempts
        contextId="task-101"
        contextKind="task"
        stage="implementation"
        labels={labels}
        initialData={{ attempts: [emptySummaryAttempt], totals: sampleData.totals }}
      />
    )

    expect(html).not.toContain('data-testid="attempt-summary-run-empty-summary"')
    expect(html).toContain("Chi tiết kỹ thuật")
  })
})
