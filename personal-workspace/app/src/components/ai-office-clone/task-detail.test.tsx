import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { TaskDetail } from "./task-detail"

describe("TaskDetail Component", () => {
  const sampleTask = {
    id: "task-1",
    key: "TASK-1",
    title: "Implement database schema",
    phase: "implementation",
    assignedRole: "developer",
    priority: "high",
    state: "APPROVED",
    version: 2,
    plan: {
      id: "plan-1",
      planVersion: 1,
      digest: "digest-1",
    },
    dependencies: [
      {
        dependsOnTaskId: "dep-1",
        dependsOnTask: {
          id: "dep-1",
          key: "TASK-0",
          title: "Initial setup",
          state: "COMPLETED",
        },
      },
    ],
    runs: [
      {
        id: "run-1",
        attempt: 1,
        status: "COMPLETED",
      },
    ],
  }

  it("renders task key, title, role, state, start button and dependencies", () => {
    const html = renderToString(<TaskDetail task={sampleTask} />)

    expect(html).toContain("TASK-1")
    expect(html).toContain("Implement database schema")
    expect(html).toContain("APPROVED")
    expect(html).toContain("Bắt đầu thực thi (Start)")
    expect(html).toContain("TASK-0")
    expect(html).toContain("Initial setup")
    expect(html).toContain("COMPLETED")
    expect(html).toContain("Lần chạy #")
  })
})
