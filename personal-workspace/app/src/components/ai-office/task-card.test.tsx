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

  it("renders KEY · title when both exist, and shortId when key falls back to raw uuid without title", () => {
    const namedHtml = renderToString(
      <TaskCard
        taskId="a8e5ca23-1234-5678-9abc-def012345678"
        taskKey="TASK-101"
        title="P01-A · Khởi tạo app"
        state="Đã duyệt"
        rawState="APPROVED"
      />
    )
    expect(namedHtml).toContain("TASK-101 · P01-A · Khởi tạo app")
    expect(namedHtml).not.toContain("a8e5ca23-1234")

    const fallbackHtml = renderToString(
      <TaskCard
        taskId="a8e5ca23-1234-5678-9abc-def012345678"
        taskKey="a8e5ca23-1234-5678-9abc-def012345678"
        title=""
        state="Đã hủy"
        rawState="CANCELLED"
      />
    )
    expect(fallbackHtml).toContain("a8e5ca23")
    expect(fallbackHtml).not.toContain("a8e5ca23-1234-5678")
    expect(fallbackHtml).toContain("Đã hủy")
  })
})
