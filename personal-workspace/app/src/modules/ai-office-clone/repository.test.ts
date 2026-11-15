import { describe, expect, it, vi } from "vitest"
import { type PrismaTransactionClient } from "./events"
import {
  addTaskDependency,
  assertNoDependencyCycle,
  CrossProjectDependencyError,
  DependencyCycleError,
  createTask,
  TaskPlanProjectMismatchError,
} from "./repository"

describe("AI Office Clone Repository & Cycle Detection Unit Tests", () => {
  it("should throw DependencyCycleError on self-dependency A -> A", async () => {
    const mockTx = {} as unknown as PrismaTransactionClient
    await expect(assertNoDependencyCycle(mockTx, "task-A", "task-A")).rejects.toThrow(
      DependencyCycleError
    )
  })

  it("should throw DependencyCycleError on direct 2-node cycle A -> B -> A", async () => {
    // Current state in DB: task-B depends on task-A (edge: task-B -> task-A)
    // Attempting to add: task-A depends on task-B (edge: task-A -> task-B)
    const mockTx = {
      aiOfficeCloneTaskDependency: {
        findMany: vi.fn().mockImplementation(({ where }: { where: { taskId: string } }) => {
          if (where.taskId === "task-B") {
            return Promise.resolve([{ dependsOnTaskId: "task-A" }])
          }
          return Promise.resolve([])
        }),
      },
    } as unknown as PrismaTransactionClient

    await expect(
      assertNoDependencyCycle(mockTx, "task-A", "task-B")
    ).rejects.toThrow(DependencyCycleError)
  })

  it("should throw DependencyCycleError on multi-node cycle A -> B -> C -> A", async () => {
    // Current state in DB: C -> B, B -> A
    // Attempting to add: A -> C
    const mockTx = {
      aiOfficeCloneTaskDependency: {
        findMany: vi.fn().mockImplementation(({ where }: { where: { taskId: string } }) => {
          if (where.taskId === "task-C") {
            return Promise.resolve([{ dependsOnTaskId: "task-B" }])
          }
          if (where.taskId === "task-B") {
            return Promise.resolve([{ dependsOnTaskId: "task-A" }])
          }
          return Promise.resolve([])
        }),
      },
    } as unknown as PrismaTransactionClient

    await expect(
      assertNoDependencyCycle(mockTx, "task-A", "task-C")
    ).rejects.toThrow(DependencyCycleError)
  })

  it("should pass when adding a valid DAG edge A -> B when B -> C", async () => {
    // Current state in DB: B -> C
    // Attempting to add: A -> B
    const mockTx = {
      aiOfficeCloneTaskDependency: {
        findMany: vi.fn().mockImplementation(({ where }: { where: { taskId: string } }) => {
          if (where.taskId === "task-B") {
            return Promise.resolve([{ dependsOnTaskId: "task-C" }])
          }
          return Promise.resolve([])
        }),
      },
    } as unknown as PrismaTransactionClient

    await expect(
      assertNoDependencyCycle(mockTx, "task-A", "task-B")
    ).resolves.toBeUndefined()
  })

  it("should throw CrossProjectDependencyError when tasks belong to different projects", async () => {
    const mockTx = {
      aiOfficeCloneTask: {
        findUnique: vi.fn().mockImplementation(({ where }: { where: { id: string } }) => {
          if (where.id === "task-1") {
            return Promise.resolve({ id: "task-1", projectId: "prj-alpha" })
          }
          if (where.id === "task-2") {
            return Promise.resolve({ id: "task-2", projectId: "prj-beta" })
          }
          return Promise.resolve(null)
        }),
      },
    } as unknown as PrismaTransactionClient

    await expect(
      addTaskDependency(mockTx, "task-1", "task-2")
    ).rejects.toThrow(CrossProjectDependencyError)
  })

  it("rejects creating a task with a plan from another project", async () => {
    const create = vi.fn()
    const mockTx = {
      aiOfficeClonePlan: {
        findUnique: vi.fn().mockResolvedValue({
          request: { projectId: "project-beta" },
        }),
      },
      aiOfficeCloneTask: { create },
    } as unknown as PrismaTransactionClient

    await expect(
      createTask(mockTx, {
        projectId: "project-alpha",
        planId: "plan-beta",
        key: "TASK-1",
        title: "Cross-project task",
      })
    ).rejects.toThrow(TaskPlanProjectMismatchError)
    expect(create).not.toHaveBeenCalled()
  })
})
