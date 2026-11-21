import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { TerminalViewer } from "./terminal-viewer"
import type { EventRecord } from "@/modules/ai-office/types"

describe("TerminalViewer Component", () => {
  it("renders event count in header and empty message when log is empty", () => {
    const html = renderToString(
      <TerminalViewer log={[]} title="Event Log" empty="No events yet" />
    )
    expect(html).toContain('data-testid="terminal-viewer"')
    expect(html).toContain("Event Log")
    expect(html).toContain('data-testid="stage-header-count"')
    expect(html).toContain("(0)")
    expect(html).toContain("No events yet")
  })

  it("renders event count in header and formatted events when log is populated", () => {
    const log: EventRecord[] = [
      {
        id: "1",
        projectId: "p1",
        type: "run.started",
        payload: { stage: "requirements" },
        createdAt: new Date(0),
      },
      {
        id: "2",
        projectId: "p1",
        type: "run.completed",
        payload: { stage: "requirements" },
        createdAt: new Date(0),
      },
    ]

    const html = renderToString(
      <TerminalViewer log={log} title="Nhật ký sự kiện" empty="Chưa có sự kiện" />
    )
    expect(html).toContain("Nhật ký sự kiện")
    expect(html).toContain('data-testid="stage-header-count"')
    expect(html).toContain("(2)")
    expect(html).toContain("#1 run.started")
    expect(html).toContain("#2 run.completed")
  })
})
