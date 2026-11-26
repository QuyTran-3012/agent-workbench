import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { ApprovalDialog } from "./approval-dialog"

describe("ApprovalDialog Component", () => {
  const samplePlan = {
    id: "plan-1",
    planVersion: 2,
    digest: "1111222233334444555566667777888899990000aaaabbbbccccddddeeeeffff",
    tasks: [
      { id: "task-1", key: "TASK-1", title: "Task 1", state: "WAITING_APPROVAL" },
      { id: "task-2", key: "TASK-2", title: "Task 2", state: "WAITING_APPROVAL" },
    ],
  }

  it("renders plan version, digest, task list and approval warning", () => {
    const html = renderToString(
      <ApprovalDialog isOpen={true} onClose={() => {}} plan={samplePlan} />
    )

    expect(html).toContain("Phê duyệt kế hoạch")
    expect(html).toContain("Plan Version")
    expect(html).toContain("1111222233334444555566667777888899990000aaaabbbbccccddddeeeeffff")
    expect(html).toContain("TASK-1")
    expect(html).toContain("TASK-2")
    expect(html).toContain("Nguyên tắc bất biến của cổng phê duyệt")
    expect(html).toContain("Xác nhận duyệt (Approve Plan)")
  })

  it("renders null when isOpen is false", () => {
    const html = renderToString(
      <ApprovalDialog isOpen={false} onClose={() => {}} plan={samplePlan} />
    )
    expect(html).toBe("")
  })

  it("design approval needs no selected tasks: the confirm button is enabled", () => {
    const html = renderToString(
      <ApprovalDialog
        isOpen={true}
        onClose={() => {}}
        scope="design"
        plan={{ id: "plan-1", planVersion: 1, digest: "a".repeat(64) }}
      />
    )
    const confirm = html.match(/<button[^>]*>[^<]*Xác nhận duyệt \(Approve Plan\)<\/button>/)?.[0] ?? ""
    expect(confirm).not.toBe("")
    expect(confirm).not.toMatch(/\sdisabled=""/)
  })

  it("plan approval with no selectable task keeps the confirm button disabled", () => {
    const html = renderToString(
      <ApprovalDialog
        isOpen={true}
        onClose={() => {}}
        plan={{ id: "plan-1", planVersion: 1, digest: "a".repeat(64), tasks: [] }}
      />
    )
    const confirm = html.match(/<button[^>]*>[^<]*Xác nhận duyệt \(Approve Plan\)<\/button>/)?.[0] ?? ""
    expect(confirm).toMatch(/\sdisabled=""/)
  })
})
