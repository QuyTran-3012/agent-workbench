import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import {
  computeElapsedSeconds,
  ElapsedTimer,
  formatElapsedSeconds,
  StatusIndicator,
} from "./status-indicator"

describe("StatusIndicator", () => {
  it("renders icon (or bouncing dots for running) and label for every node and edge status with reduced-motion guards", () => {
    const cases = [
      { status: "idle" as const, label: "Chờ", cls: "text-muted-foreground", animated: false, dots: false },
      { status: "running" as const, label: "Đang chạy", cls: "text-primary", animated: true, dots: true },
      { status: "transferring" as const, label: "Đang bàn giao", cls: "text-primary", animated: true, dots: false },
      { status: "completed" as const, label: "Hoàn tất", cls: "text-emerald-700", animated: false, dots: false },
      { status: "failed" as const, label: "Lỗi", cls: "text-destructive", animated: false, dots: false },
      { status: "blocked" as const, label: "Cần bạn", cls: "text-amber-800", animated: true, dots: false },
    ]

    for (const c of cases) {
      const html = renderToString(<StatusIndicator status={c.status} label={c.label} />)
      if (c.dots) {
        expect(html).toContain('data-testid="running-dots"')
        expect(html).toContain('aria-live="polite"')
        expect(html).not.toContain("<svg")
      } else {
        expect(html).toContain("<svg")
        expect(html).not.toContain('data-testid="running-dots"')
      }
      expect(html).toContain(c.label)
      expect(html).toContain(c.cls)
      if (c.animated) {
        expect(html).toContain("motion-reduce:animate-none")
      }
    }
  })
})

describe("formatElapsedSeconds", () => {
  it("formats elapsed seconds as mm:ss or h:mm:ss", () => {
    expect(formatElapsedSeconds(0)).toBe("00:00")
    expect(formatElapsedSeconds(125)).toBe("02:05")
    expect(formatElapsedSeconds(3725)).toBe("1:02:05")
    expect(formatElapsedSeconds(-5)).toBe("00:00")
    expect(formatElapsedSeconds(Number.NaN)).toBe("00:00")
  })

  it("computes elapsed seconds from startedAt and clamps negative deltas", () => {
    const startedAt = "2026-11-29T10:00:00.000Z"
    expect(computeElapsedSeconds(startedAt, Date.parse("2026-11-29T10:02:05.000Z"))).toBe(125)
    expect(computeElapsedSeconds(startedAt, Date.parse("2026-11-29T09:59:50.000Z"))).toBe(0)
    expect(computeElapsedSeconds("invalid-date", Date.now())).toBeNull()
    expect(computeElapsedSeconds(undefined, Date.now())).toBeNull()
  })
})

describe("ElapsedTimer", () => {
  it("renders a stable placeholder on SSR while running and nothing when not running", () => {
    const runningHtml = renderToString(
      <ElapsedTimer startedAt="2026-11-29T10:00:00.000Z" isRunning />
    )
    expect(runningHtml).toContain('data-testid="elapsed-timer"')
    expect(runningHtml).toContain("--:--")

    const stoppedHtml = renderToString(
      <ElapsedTimer startedAt="2026-11-29T10:00:00.000Z" isRunning={false} />
    )
    expect(stoppedHtml).toBe("")
  })
})
