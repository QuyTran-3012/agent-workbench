import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { AgentNode } from "./agent-node"

describe("AgentNode", () => {
  it("applies the shared stage status palette and reduced-motion guards across all 5 states", () => {
    const runningHtml = renderToString(
      <AgentNode stage="implementation" stageLabel="Triển khai code" status="running" statusLabel="Đang chạy" />
    )
    expect(runningHtml).toContain("bg-teal-50/90")
    expect(runningHtml).toContain("border-primary")
    expect(runningHtml).toContain("animate-pulse")
    expect(runningHtml).toContain("motion-reduce:animate-none")
    expect(runningHtml).toContain("Đang chạy")

    const completedHtml = renderToString(
      <AgentNode stage="implementation" stageLabel="Triển khai code" status="completed" statusLabel="Hoàn tất" />
    )
    expect(completedHtml).toContain("bg-emerald-50/90")
    expect(completedHtml).toContain("border-l-4")
    expect(completedHtml).toContain("Hoàn tất")

    const failedHtml = renderToString(
      <AgentNode stage="implementation" stageLabel="Triển khai code" status="failed" statusLabel="Lỗi" />
    )
    expect(failedHtml).toContain("bg-red-50/90")
    expect(failedHtml).toContain("border-destructive")
    expect(failedHtml).toContain('text-destructive">Triển khai code')
    expect(failedHtml).toContain("Lỗi")

    const blockedHtml = renderToString(
      <AgentNode stage="implementation" stageLabel="Triển khai code" status="blocked" statusLabel="Cần bạn" />
    )
    expect(blockedHtml).toContain("bg-amber-50/90")
    expect(blockedHtml).toContain("border-dashed")
    expect(blockedHtml).toContain("border-amber-500")
    expect(blockedHtml).toContain("animate-pulse")
    expect(blockedHtml).toContain("motion-reduce:animate-none")
    expect(blockedHtml).toContain("Cần bạn")

    const idleHtml = renderToString(
      <AgentNode stage="implementation" stageLabel="Triển khai code" status="idle" statusLabel="Chờ" />
    )
    expect(idleHtml).toContain("bg-card")
    expect(idleHtml).toContain("border-border")
    expect(idleHtml).toContain("Chờ")
  })
})
