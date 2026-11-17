import { describe, it, expect } from "vitest"
import {
  isTaskLinkApproved,
  linkTaskToTasksBoard,
  syncTaskToTasksBoard,
} from "./task-link"

describe("ai-office-clone task-link module (D5)", () => {
  it("reports D5 as unapproved by default", () => {
    expect(isTaskLinkApproved()).toBe(false)
  })

  it("does not link tasks to Tasks board while D5 is unapproved", async () => {
    const res = await linkTaskToTasksBoard({
      taskId: "task-1",
      projectId: "proj-1",
      title: "Test Task",
      ownerId: "user-1",
    })

    expect(res.linked).toBe(false)
    expect(res.linkedTaskId).toBeNull()
    expect(res.reason).toContain("D5_NOT_APPROVED")
  })

  it("does not sync task state to Tasks board while D5 is unapproved", async () => {
    const res = await syncTaskToTasksBoard({
      taskId: "task-1",
      linkedTaskId: "linked-1",
      state: "RUNNING",
    })

    expect(res.synced).toBe(false)
    expect(res.reason).toBe("D5_NOT_APPROVED")
  })
})
