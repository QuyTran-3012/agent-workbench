import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { AgentNode } from "./agent-node"

describe("AgentNode", () => {
  it("applies the shared stage status palette and reduced-motion guards across all 5 states", () => {
    const runningHtml = renderToString(
      <AgentNode
        stage="implementation"
        stageLabel="Triển khai code"
        status="running"
        statusLabel="Đang chạy"
        startedAt="2026-11-29T10:00:00.000Z"
      />
    )
    expect(runningHtml).toContain('data-status="running"')
    expect(runningHtml).toContain("ai-stage-node")
    expect(runningHtml).toContain("bg-teal-50/90")
    expect(runningHtml).toContain("border-primary")
    expect(runningHtml).toContain('data-testid="running-dots"')
    expect(runningHtml).toContain('data-testid="progress-implementation"')
    expect(runningHtml).toContain('data-testid="elapsed-implementation"')
    expect(runningHtml).toContain("--:--")
    expect(runningHtml).toContain('aria-live="polite"')
    expect(runningHtml).toContain("motion-reduce:animate-none")
    expect(runningHtml).toContain("Đang chạy")

    const completedHtml = renderToString(
      <AgentNode
        stage="implementation"
        stageLabel="Triển khai code"
        status="completed"
        statusLabel="Hoàn tất"
        startedAt="2026-11-29T10:00:00.000Z"
      />
    )
    expect(completedHtml).toContain('data-status="completed"')
    expect(completedHtml).toContain("bg-emerald-50/90")
    expect(completedHtml).toContain("border-l-4")
    expect(completedHtml).toContain("Hoàn tất")
    expect(completedHtml).not.toContain('data-testid="running-dots"')
    expect(completedHtml).not.toContain('data-testid="progress-implementation"')
    expect(completedHtml).not.toContain('data-testid="elapsed-implementation"')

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

  it("renders button semantics with aria-expanded, handles click, and mounts children only when selected", () => {
    const collapsedHtml = renderToString(
      <AgentNode
        stage="implementation"
        stageLabel="Triển khai code"
        status="completed"
        statusLabel="Hoàn tất"
        isSelected={false}
        detailsId="mobile-stage-details-implementation"
      >
        <div data-testid="inline-details">Details body</div>
      </AgentNode>
    )
    expect(collapsedHtml).toContain("<button")
    expect(collapsedHtml).toContain('type="button"')
    expect(collapsedHtml).toContain('aria-expanded="false"')
    expect(collapsedHtml).not.toContain('data-testid="inline-details"')

    const expandedHtml = renderToString(
      <AgentNode
        stage="implementation"
        stageLabel="Triển khai code"
        status="completed"
        statusLabel="Hoàn tất"
        isSelected={true}
        detailsId="mobile-stage-details-implementation"
      >
        <div data-testid="inline-details">Details body</div>
      </AgentNode>
    )
    expect(expandedHtml).toContain('aria-expanded="true"')
    expect(expandedHtml).toContain('aria-controls="mobile-stage-details-implementation"')
    expect(expandedHtml).toContain('data-testid="inline-details"')
    expect(expandedHtml.indexOf('data-testid="node-implementation"')).toBeLessThan(
      expandedHtml.indexOf('data-testid="inline-details"')
    )

    const onSelect = vi.fn()
    const el = AgentNode({
      stage: "implementation",
      stageLabel: "Triển khai code",
      status: "idle",
      statusLabel: "Chờ",
      onSelect,
    })
    const button = el.props.children[0]
    expect(button.type).toBe("button")
    button.props.onClick()
    expect(onSelect).toHaveBeenCalledTimes(1)
  })
})
