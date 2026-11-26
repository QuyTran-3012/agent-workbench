import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { TaskCard } from "./task-card"

describe("TaskCard", () => {
  it("task card in NEEDS_INPUT shows reason and \"Xem cần làm gì\" button", () => {
    const onOpenInput = vi.fn()
    const html = renderToString(
      <TaskCard
        taskKey="TASK-102"
        title="Setup payment webhook"
        state="Chờ bạn quyết"
        rawState="NEEDS_INPUT"
        inputKind="missing_env"
        itemLabels={["STRIPE_WEBHOOK_SECRET"]}
        onOpenInput={onOpenInput}
      />
    )

    expect(html).toContain("TASK-102")
    expect(html).toContain("Setup payment webhook")
    expect(html).toContain("Chờ bạn quyết")
    expect(html).toContain("STRIPE_WEBHOOK_SECRET")
    expect(html).toContain("Xem cần làm gì")
    expect(html).toContain("amber")
  })

  it("does not show input button for non-NEEDS_INPUT states", () => {
    const html = renderToString(
      <TaskCard
        taskKey="TASK-103"
        title="Build UI"
        state="Đang chạy"
        rawState="RUNNING"
      />
    )

    expect(html).not.toContain("Xem cần làm gì")
  })
})
