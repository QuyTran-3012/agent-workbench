import { describe, expect, test } from "vitest"
import { renderToString } from "react-dom/server"
import { WorkTabs, type WorkTaskItem } from "./work-tabs"

describe("WorkTabs", () => {
  test("renders runCount and lastFailedStage correctly in tasks tab", () => {
    const tasks: WorkTaskItem[] = [
      {
        id: "task-1",
        key: "TASK-001",
        title: "Build feature A",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "FAILED",
        version: 5,
        runCount: 3,
        lastFailedStage: "final-review",
      },
      {
        id: "task-2",
        key: "TASK-002",
        title: "Build feature B",
        phase: "implementation",
        assignedRole: "reviewer",
        priority: "medium",
        state: "PLANNED",
        version: 1,
        runCount: 0,
        lastFailedStage: null,
      },
    ]

    const html = renderToString(
      <WorkTabs
        projects={[{ id: "p1", key: "proj", name: "Project 1" }]}
        initialRequests={[]}
        initialPlans={[]}
        initialTasks={tasks}
        initialTab="tasks"
      />
    )

    // A task with runCount 3 and lastFailedStage "final-review" renders "Đã chạy 3 lần · lỗi ở final-review"
    expect(html).toContain("Đã chạy 3 lần · lỗi ở final-review")

    // runCount 0 renders "Chưa chạy"
    expect(html).toContain("Chưa chạy")

    // "Phiên bản" no longer appears
    expect(html).not.toContain("Phiên bản")
  })

  test("renders Vietnamese-only tab labels", () => {
    const html = renderToString(
      <WorkTabs
        projects={[]}
        initialRequests={[]}
        initialPlans={[]}
        initialTasks={[]}
        initialTab="requests"
      />
    )

    expect(html).toContain("Bản nháp chờ lập plan")
    expect(html).toContain("Kế hoạch")
    expect(html).toContain("Tác vụ")
    expect(html).not.toContain("Draft chờ lập plan")
    expect(html).not.toContain("Kế hoạch (Plans)")
    expect(html).not.toContain("Tác vụ (Tasks)")
  })
})
