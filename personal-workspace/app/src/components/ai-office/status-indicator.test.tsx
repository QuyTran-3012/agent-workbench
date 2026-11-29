import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { StatusIndicator } from "./status-indicator"

describe("StatusIndicator", () => {
  it("renders icon and label for every node and edge status with reduced-motion guards", () => {
    const cases = [
      { status: "idle" as const, label: "Chờ", cls: "text-muted-foreground", animated: false },
      { status: "running" as const, label: "Đang chạy", cls: "text-primary", animated: true },
      { status: "transferring" as const, label: "Đang bàn giao", cls: "text-primary", animated: true },
      { status: "completed" as const, label: "Hoàn tất", cls: "text-emerald-700", animated: false },
      { status: "failed" as const, label: "Lỗi", cls: "text-destructive", animated: false },
      { status: "blocked" as const, label: "Cần bạn", cls: "text-amber-800", animated: true },
    ]

    for (const c of cases) {
      const html = renderToString(<StatusIndicator status={c.status} label={c.label} />)
      expect(html).toContain("<svg")
      expect(html).toContain(c.label)
      expect(html).toContain(c.cls)
      if (c.animated) {
        expect(html).toContain("motion-reduce:animate-none")
      }
    }
  })
})
