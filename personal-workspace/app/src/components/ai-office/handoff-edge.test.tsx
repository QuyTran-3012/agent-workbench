import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { HandoffEdge } from "./handoff-edge"

describe("HandoffEdge", () => {
  it("exposes data-status attribute and renders status indicator", () => {
    const transferringHtml = renderToString(
      <HandoffEdge from="implementation" to="verification" status="transferring" label="Đang bàn giao" />
    )
    expect(transferringHtml).toContain('data-status="transferring"')
    expect(transferringHtml).toMatch(/implementation.*→.*verification/)
    expect(transferringHtml).toContain("Đang bàn giao")

    const completedHtml = renderToString(
      <HandoffEdge from="implementation" to="verification" status="completed" label="Hoàn tất" />
    )
    expect(completedHtml).toContain('data-status="completed"')
    expect(completedHtml).toContain("Hoàn tất")
  })
})
