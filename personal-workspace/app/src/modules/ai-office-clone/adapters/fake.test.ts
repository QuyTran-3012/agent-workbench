import { describe, it, expect, vi } from "vitest"
import { executeFakeTaskRun } from "./fake"
import type { PrismaClient } from "@/generated/prisma/client"

describe("AI Office Clone Fake Adapter", () => {
  it("executes task run to completion without spawning any real CLI or child processes", async () => {
    const task = {
      id: "task-fake-1",
      projectId: "proj-1",
      planId: "plan-1",
      key: "TASK-1",
      phase: "implementation",
      assignedRole: "developer",
      state: "QUEUED",
      version: 1,
    }

    const createdAgentRun = {
      id: "agent-run-fake-1",
      taskRunId: "run-fake-1",
      status: "running",
    }

    const mockTx = {
      aiOfficeCloneTask: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ ...task, version: 2 }),
      },
      aiOfficeCloneTaskRun: {
        update: vi.fn().mockResolvedValue({}),
      },
      aiOfficeCloneAgentRun: {
        update: vi.fn().mockResolvedValue({}),
      },
      aiOfficeCloneArtifact: {
        create: vi.fn().mockResolvedValue({ id: "art-1" }),
      },
      aiOfficeCloneHandoff: {
        create: vi.fn().mockResolvedValue({ id: "handoff-1" }),
      },
      aiOfficeCloneEvent: {
        create: vi.fn().mockResolvedValue({ id: BigInt(101), projectId: "proj-1", taskId: "task-fake-1", type: "run.started", createdAt: new Date() }),
      },
      aiOfficeCloneAuditLog: {
        create: vi.fn().mockResolvedValue({}),
      },
      $executeRaw: vi.fn().mockResolvedValue(1),
    }

    const mockDb = {
      aiOfficeCloneTask: {
        findUnique: vi.fn().mockResolvedValue(task),
      },
      aiOfficeCloneAgentRun: {
        create: vi.fn().mockResolvedValue(createdAgentRun),
        update: vi.fn().mockResolvedValue({}),
      },
      $transaction: vi.fn().mockImplementation(async (callback) => callback(mockTx)),
    } as unknown as PrismaClient

    const result = await executeFakeTaskRun(mockDb, {
      projectId: "proj-1",
      taskId: "task-fake-1",
      taskRunId: "run-fake-1",
      attempt: 1,
    })

    expect(result.ok).toBe(true)
    expect(result.status).toBe("COMPLETED")
    expect(result.agentRunId).toBe("agent-run-fake-1")

    // Verify artifact and handoff were created
    expect(mockTx.aiOfficeCloneArtifact.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          taskId: "task-fake-1",
          type: "markdown",
        }),
      })
    )

    expect(mockTx.aiOfficeCloneHandoff.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          taskId: "task-fake-1",
          status: "accepted",
        }),
      })
    )
  })

  it("handles cancellation gracefully when cancel is requested", async () => {
    const task = {
      id: "task-fake-cancel",
      projectId: "proj-1",
      planId: "plan-1",
      key: "TASK-2",
      phase: "implementation",
      assignedRole: "developer",
      state: "QUEUED",
      version: 1,
    }

    const mockTx = {
      aiOfficeCloneTask: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ ...task, state: "CANCELLED", version: 2 }),
      },
      aiOfficeCloneTaskRun: {
        update: vi.fn().mockResolvedValue({}),
      },
      aiOfficeCloneAgentRun: {
        update: vi.fn().mockResolvedValue({}),
      },
      aiOfficeCloneEvent: {
        create: vi.fn().mockResolvedValue({ id: BigInt(102), projectId: "proj-1", taskId: "task-fake-cancel", type: "task.cancelled", createdAt: new Date() }),
      },
      $executeRaw: vi.fn().mockResolvedValue(1),
    }

    const mockDb = {
      aiOfficeCloneTask: {
        findUnique: vi.fn()
          .mockResolvedValueOnce(task)
          .mockResolvedValueOnce({ ...task, state: "CANCEL_REQUESTED", version: 2 }),
      },
      aiOfficeCloneAgentRun: {
        create: vi.fn().mockResolvedValue({ id: "agent-run-cancelled" }),
        update: vi.fn().mockResolvedValue({}),
      },
      $transaction: vi.fn().mockImplementation(async (callback) => callback(mockTx)),
    } as unknown as PrismaClient

    const result = await executeFakeTaskRun(mockDb, {
      projectId: "proj-1",
      taskId: "task-fake-cancel",
      taskRunId: "run-cancel",
      attempt: 1,
    })

    expect(result.ok).toBe(true)
    expect(result.status).toBe("CANCELLED")
  })

  it("is idempotent: skips execution if task is already completed", async () => {
    const completedTask = {
      id: "task-completed",
      projectId: "proj-1",
      state: "COMPLETED",
      version: 3,
    }

    const mockDb = {
      aiOfficeCloneTask: {
        findUnique: vi.fn().mockResolvedValue(completedTask),
      },
    } as unknown as PrismaClient

    const result = await executeFakeTaskRun(mockDb, {
      projectId: "proj-1",
      taskId: "task-completed",
      taskRunId: "run-dup",
      attempt: 1,
    })

    expect(result.ok).toBe(true)
    expect(result.status).toBe("COMPLETED")
    expect(result.skipped).toBe(true)
  })
})
