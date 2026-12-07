import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { AgentRunAttempt } from "@/modules/ai-office/agent-run-files"
import { AgentRunFileDialog } from "./agent-run-file-dialog"

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div data-testid="dialog-root">{children}</div> : null,
  DialogContent: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dialog-content">{children}</div>
  ),
  DialogHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DialogTitle: ({ children }: { children: React.ReactNode }) => (
    <h2>{children}</h2>
  ),
  DialogDescription: ({ children }: { children: React.ReactNode }) => (
    <p>{children}</p>
  ),
}))

const baseAttempt: AgentRunAttempt = {
  id: "run-1",
  attempt: 1,
  status: "completed",
  cli: "claude",
  role: "coder",
  startedAt: "2026-11-24T10:00:00.000Z",
  endedAt: "2026-11-24T10:01:00.000Z",
  durationMs: 60000,
  exitCode: 0,
  errorKind: null,
  reason: null,
  skills: [],
  inputTokens: 100,
  outputTokens: 50,
  cachedTokens: 0,
  costUsd: 0.001,
  files: {
    prompt: true,
    outputs: ["final-review.md"],
    stdout: false,
    stderr: false,
  },
  events: [
    {
      type: "run.started",
      createdAt: "2026-11-24T10:00:00.000Z",
      message: null,
    },
  ],
}

describe("AgentRunFileDialog", () => {
  it("renders copy button and missing log notice when stdout/stderr are absent", () => {
    const html = renderToString(
      <AgentRunFileDialog
        open={true}
        onOpenChange={() => {}}
        attempt={baseAttempt}
        initialKind="log"
        labels={{}}
      />
    )

    expect(html).toContain('data-testid="agent-run-file-copy"')
    expect(html).toContain("không có log cho lần chạy này")
    expect(html).toContain('data-testid="agent-run-timeline"')
    expect(html).toContain("font-mono")
    expect(html).toContain("overflow-y-auto")
  })

  it("renders stdout and stderr tabs when log files exist", () => {
    const html = renderToString(
      <AgentRunFileDialog
        open={true}
        onOpenChange={() => {}}
        attempt={{
          ...baseAttempt,
          files: { ...baseAttempt.files, stdout: true, stderr: true },
        }}
        initialKind="log"
        labels={{}}
      />
    )

    expect(html).toContain(">stdout<")
    expect(html).toContain(">stderr<")
    expect(html).not.toContain("không có log cho lần chạy này")
  })

  it("renders Dễ đọc view by default with Thô toggle for stream-json stdout.log", () => {
    const streamStdout = [
      JSON.stringify({ type: "system", subtype: "init" }),
      JSON.stringify({
        type: "assistant",
        message: {
          content: [
            { type: "text", text: "Đang chạy kiểm tra" },
            { type: "tool_use", name: "Bash", input: { command: "npm test" } },
          ],
        },
      }),
      JSON.stringify({
        type: "result",
        is_error: false,
        usage: { input_tokens: 50, output_tokens: 20, cache_read_input_tokens: 0 },
      }),
    ].join("\n")

    const attemptWithStdout: AgentRunAttempt = {
      ...baseAttempt,
      files: { ...baseAttempt.files, stdout: true },
    }

    const readableHtml = renderToString(
      <AgentRunFileDialog
        open={true}
        onOpenChange={() => {}}
        attempt={attemptWithStdout}
        initialKind="log"
        initialLogTab="stdout"
        initialFileCache={{ "stdout.log": { content: streamStdout, truncated: false } }}
        labels={{}}
      />
    )

    expect(readableHtml).toContain('data-testid="agent-run-log-view-toggle"')
    expect(readableHtml).toContain("Dễ đọc")
    expect(readableHtml).toContain("Thô")
    expect(readableHtml).toContain('data-testid="agent-run-file-readable"')
    expect(readableHtml).toContain("Đang chạy kiểm tra")
    expect(readableHtml).toContain("Chạy npm test")
    expect(readableHtml).toContain("Kết quả (ok): 50 in / 20 out")
    expect(readableHtml).not.toContain('data-testid="agent-run-file-content"')

    const rawHtml = renderToString(
      <AgentRunFileDialog
        open={true}
        onOpenChange={() => {}}
        attempt={attemptWithStdout}
        initialKind="log"
        initialLogTab="stdout"
        initialLogViewMode="raw"
        initialFileCache={{ "stdout.log": { content: streamStdout, truncated: false } }}
        labels={{}}
      />
    )
    expect(rawHtml).toContain('data-testid="agent-run-file-content"')
    expect(rawHtml).not.toContain('data-testid="agent-run-file-readable"')
  })

  it("renders plain-text stdout.log directly without readable toggle", () => {
    const attemptWithStdout: AgentRunAttempt = {
      ...baseAttempt,
      files: { ...baseAttempt.files, stdout: true },
    }
    const html = renderToString(
      <AgentRunFileDialog
        open={true}
        onOpenChange={() => {}}
        attempt={attemptWithStdout}
        initialKind="log"
        initialLogTab="stdout"
        initialFileCache={{
          "stdout.log": { content: "plain line 1\nplain line 2", truncated: false },
        }}
        labels={{}}
      />
    )
    expect(html).not.toContain('data-testid="agent-run-log-view-toggle"')
    expect(html).toContain('data-testid="agent-run-file-content"')
    expect(html).toContain("plain line 1")
  })
})
