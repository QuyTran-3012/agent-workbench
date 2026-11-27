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
})
