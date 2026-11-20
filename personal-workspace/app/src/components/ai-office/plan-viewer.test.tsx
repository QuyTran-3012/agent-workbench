import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { PlanViewer, type PlanData } from "./plan-viewer"

describe("PlanViewer Component", () => {
  const samplePlans: PlanData[] = [
    {
      id: "plan-1",
      requestId: "req-1",
      planVersion: 1,
      digest: "aabbccdd00112233aabbccdd00112233aabbccdd00112233aabbccdd00112233",
      status: "active",
      artifacts: [
        {
          id: "art-1",
          path: "plans/PLAN-001/requirements.md",
          type: "text/markdown",
          sha256: "sha-req",
        },
        {
          id: "art-2",
          path: "plans/PLAN-001/tasks.json",
          type: "application/json",
          sha256: "sha-tasks",
        },
      ],
      tasks: [
        {
          id: "task-1",
          key: "TASK-1",
          title: "Setup Auth",
          phase: "implementation",
          assignedRole: "developer",
          priority: "high",
          state: "WAITING_APPROVAL",
          version: 1,
        },
      ],
    },
  ]

  it("renders request title, tasks, collapsed technical files and actions", () => {
    const html = renderToString(
      <PlanViewer plans={[{ ...samplePlans[0], requestTitle: "trang demo" }]} />
    )

    expect(html).toContain("trang demo</h2>")
    expect(html).not.toContain("Kế hoạch phiên bản")
    expect(html).toContain("Viết lại plan")
    expect(html).toContain("aabbccdd00112233aabbccdd00112233aabbccdd00112233aabbccdd00112233")
    expect(html).toContain("requirements.md")
    expect(html).toContain("tasks.json")
    expect(html).toContain("TASK-1")
    expect(html).toContain("Setup Auth")
    expect(html).toContain("Phê duyệt kế hoạch")
  })

  it("hides re-write once a task has started", () => {
    const started = {
      ...samplePlans[0],
      tasks: [{ ...samplePlans[0].tasks![0], state: "RUNNING" }],
    }
    expect(renderToString(<PlanViewer plans={[started]} />)).not.toContain("Viết lại plan")
  })
})
