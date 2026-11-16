import { describe, expect, it, vi } from "vitest"
import { type PrismaTransactionClient } from "./events"
import {
  ConcurrencyVersionError,
  IdempotencyConflictError,
} from "./repository"
import {
  approvePlanService,
  PlanDigestMismatchError,
  PlanVersionOutdatedError,
  PlanVersionSequenceError,
  startTaskService,
  submitPlanService,
  TaskDependencyBlockedError,
  TaskMissingApprovalError,
} from "./service"

type MockFunction = ReturnType<typeof vi.fn>

interface MockTransaction {
  aiOfficeCloneProject: Record<string, MockFunction>
  aiOfficeCloneRequest: Record<string, MockFunction>
  aiOfficeClonePlan: Record<string, MockFunction>
  aiOfficeCloneTask: Record<string, MockFunction>
  aiOfficeCloneTaskDependency: Record<string, MockFunction>
  aiOfficeCloneTaskRun: Record<string, MockFunction>
  aiOfficeCloneApproval: Record<string, MockFunction>
  aiOfficeCloneEvent: Record<string, MockFunction>
  aiOfficeCloneAuditLog: Record<string, MockFunction>
  aiOfficeCloneAgentProfile: Record<string, MockFunction>
  $executeRaw: MockFunction
  $queryRaw: MockFunction
}

const mockTx: MockTransaction = {
  aiOfficeCloneProject: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "prj-1", version: 2 }),
    findMany: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  aiOfficeCloneRequest: {
    create: vi.fn(),
    findUniqueOrThrow: vi.fn(),
  },
  aiOfficeClonePlan: {
    create: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
  },
  aiOfficeCloneTask: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    findMany: vi.fn(),
    updateMany: vi.fn(),
  },
  aiOfficeCloneTaskDependency: {
    findMany: vi.fn(),
    upsert: vi.fn(),
  },
  aiOfficeCloneTaskRun: {
    create: vi.fn(),
    findUnique: vi.fn().mockResolvedValue(null),
    findFirst: vi.fn(),
  },
  aiOfficeCloneApproval: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  aiOfficeCloneEvent: {
    create: vi.fn().mockResolvedValue({
      id: BigInt(100),
      projectId: "prj-1",
      taskId: "task-1",
      type: "test",
      payload: {},
      createdAt: new Date(),
    }),
  },
  aiOfficeCloneAuditLog: {
    create: vi.fn().mockResolvedValue({
      id: "audit-1",
      actor: "user-1",
      action: "test",
      target: "target-1",
      before: null,
      after: null,
      createdAt: new Date(),
    }),
  },
  aiOfficeCloneAgentProfile: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "prof-1", version: 2 }),
    findFirst: vi.fn(),
    findMany: vi.fn().mockResolvedValue([]),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  $executeRaw: vi.fn().mockResolvedValue(1),
  $queryRaw: vi.fn().mockResolvedValue([]),
}

vi.mock("@/server/db", () => ({
  prisma: {
    $transaction: vi.fn(
      async <T>(cb: (tx: PrismaTransactionClient) => Promise<T>): Promise<T> =>
        cb(mockTx as unknown as PrismaTransactionClient)
    ),
  },
}))

describe("AI Office Clone Service Unit Tests (Core Acceptance Criteria)", () => {
  const activeDigest =
    "1111111111111111111111111111111111111111111111111111111111111111"
  const oldDigest =
    "0000000000000000000000000000000000000000000000000000000000000000"

  it("duyệt digest cũ bị từ chối: should throw PlanDigestMismatchError when approval digest does not match active plan", async () => {
    mockTx.aiOfficeClonePlan.findFirst.mockResolvedValueOnce({
      id: "plan-1",
      requestId: "req-1",
      planVersion: 1,
      digest: activeDigest,
      status: "active",
      request: { id: "req-1", projectId: "prj-1" },
    })

    await expect(
      approvePlanService({
        scope: "plan",
        targetId: "plan-1",
        planVersion: 1,
        digest: oldDigest,
        taskIds: ["task-1"],
        actorId: "admin-1",
        channel: "web",
        action: "approve",
      })
    ).rejects.toThrow(PlanDigestMismatchError)
  })

  it("should throw PlanVersionOutdatedError when approval planVersion does not match active plan version", async () => {
    mockTx.aiOfficeClonePlan.findFirst.mockResolvedValueOnce({
      id: "plan-1",
      requestId: "req-1",
      planVersion: 2,
      digest: activeDigest,
      status: "active",
      request: { id: "req-1", projectId: "prj-1" },
    })

    await expect(
      approvePlanService({
        scope: "plan",
        targetId: "plan-1",
        planVersion: 1, // Outdated version
        digest: activeDigest,
        taskIds: ["task-1"],
        actorId: "admin-1",
        channel: "web",
        action: "approve",
      })
    ).rejects.toThrow(PlanVersionOutdatedError)
  })

  it("plan version mới vô hiệu approval cũ: submitPlanService invalidates APPROVED tasks back to WAITING_APPROVAL", async () => {
    mockTx.aiOfficeCloneRequest.findUniqueOrThrow.mockResolvedValueOnce({
      id: "req-1",
      projectId: "prj-1",
    })
    mockTx.aiOfficeClonePlan.findFirst.mockResolvedValueOnce({ planVersion: 1 })

    mockTx.aiOfficeClonePlan.updateMany.mockResolvedValueOnce({ count: 1 })

    // Previously approved task
    mockTx.aiOfficeCloneTask.findMany.mockResolvedValueOnce([
      { id: "task-1", state: "APPROVED", version: 1 },
    ])
    mockTx.aiOfficeCloneTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeCloneTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-1",
      state: "WAITING_APPROVAL",
      version: 2,
    })

    mockTx.aiOfficeClonePlan.create.mockResolvedValueOnce({
      id: "plan-2",
      requestId: "req-1",
      planVersion: 2,
      digest: activeDigest,
      status: "active",
    })

    const newPlan = await submitPlanService(
      {
        requestId: "req-1",
        planVersion: 2,
        digest: activeDigest,
        status: "active",
      },
      "planner-1"
    )

    expect(newPlan.id).toBe("plan-2")
    // Verify task state was updated to WAITING_APPROVAL
    expect(mockTx.aiOfficeCloneTask.updateMany).toHaveBeenCalledWith({
      where: { id: "task-1", version: 1 },
      data: expect.objectContaining({ state: "WAITING_APPROVAL" }),
    })
  })

  it("rejects a plan version that does not follow the latest version", async () => {
    mockTx.aiOfficeCloneRequest.findUniqueOrThrow.mockResolvedValueOnce({
      id: "req-1",
      projectId: "prj-1",
    })
    mockTx.aiOfficeClonePlan.findFirst.mockResolvedValueOnce({ planVersion: 3 })

    await expect(
      submitPlanService(
        { requestId: "req-1", planVersion: 2, digest: activeDigest },
        "planner-1"
      )
    ).rejects.toThrow(PlanVersionSequenceError)
  })

  it("start task checks: requires active approval before starting", async () => {
    mockTx.aiOfficeCloneTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      plan: { planVersion: 1, digest: activeDigest },
    })

    // No approval found
    mockTx.aiOfficeCloneApproval.findMany.mockResolvedValueOnce([])

    await expect(
      startTaskService({
        taskId: "task-1",
        actorId: "user-1",
        expectedVersion: 1,
        idempotencyKey: "key-1",
      })
    ).rejects.toThrow(TaskMissingApprovalError)
  })

  it("start task checks: blocks start if dependency is not completed", async () => {
    mockTx.aiOfficeCloneTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-2",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      plan: { planVersion: 1, digest: activeDigest },
    })

    mockTx.aiOfficeCloneApproval.findMany.mockResolvedValueOnce([{
      id: "appr-1",
      digest: activeDigest,
      action: "approve",
      taskIds: ["task-2"],
    }])

    // Dependency task-1 is still in RUNNING (not COMPLETED)
    mockTx.aiOfficeCloneTaskDependency.findMany.mockResolvedValueOnce([
      {
        taskId: "task-2",
        dependsOnTaskId: "task-1",
        dependsOnTask: { id: "task-1", state: "RUNNING" },
      },
    ])

    mockTx.aiOfficeCloneTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeCloneTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-2",
      state: "BLOCKED",
      version: 2,
    })

    await expect(
      startTaskService({
        taskId: "task-2",
        actorId: "user-1",
        expectedVersion: 1,
        idempotencyKey: "key-2",
      })
    ).rejects.toThrow(TaskDependencyBlockedError)
  })

  it("start đồng thời hai lần chỉ có một run: concurrent start fails on version mismatch or idempotency conflict", async () => {
    mockTx.aiOfficeCloneTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-1",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      plan: { planVersion: 1, digest: activeDigest },
    })

    mockTx.aiOfficeCloneApproval.findMany.mockResolvedValueOnce([{
      id: "appr-1",
      digest: activeDigest,
      action: "approve",
      taskIds: ["task-1"],
    }])

    mockTx.aiOfficeCloneTaskDependency.findMany.mockResolvedValueOnce([])

    // Simulated optimistic lock failure (another concurrent turn already incremented version)
    mockTx.aiOfficeCloneTask.updateMany.mockResolvedValueOnce({ count: 0 })

    await expect(
      startTaskService({
        taskId: "task-1",
        actorId: "user-1",
        expectedVersion: 1,
        idempotencyKey: "key-1",
      })
    ).rejects.toThrow(ConcurrencyVersionError)
  })

  it("start task with duplicate idempotency key throws IdempotencyConflictError", async () => {
    mockTx.aiOfficeCloneTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-1",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      plan: { planVersion: 1, digest: activeDigest },
    })

    mockTx.aiOfficeCloneApproval.findMany.mockResolvedValueOnce([{
      id: "appr-1",
      digest: activeDigest,
      action: "approve",
      taskIds: ["task-1"],
    }])

    mockTx.aiOfficeCloneTaskDependency.findMany.mockResolvedValueOnce([])
    mockTx.aiOfficeCloneTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeCloneTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-1",
      state: "QUEUED",
      version: 2,
    })

    // Existing run with same idempotency key
    mockTx.aiOfficeCloneTaskRun.findUnique.mockResolvedValueOnce({
      id: "run-existing",
      idempotencyKey: "duplicate-key",
    })

      await expect(
        startTaskService({
          taskId: "task-1",
          actorId: "user-1",
          expectedVersion: 1,
          idempotencyKey: "duplicate-key",
        })
      ).rejects.toThrow(IdempotencyConflictError)
    })

    describe("T5 Project & Profile Concurrency & Snapshot Tests", () => {
      it("Hai tab lưu cùng version trên project: tab sau bị 409 ConcurrencyVersionError", async () => {
        const { updateProjectService } = await import("./service")

        // First tab loads project at version 1
        mockTx.aiOfficeCloneProject.findUnique.mockResolvedValue({
          id: "prj-1",
          name: "Project Initial",
          repoRoot: "D:\\Claude-storage",
          defaultBranch: "main",
          protectedBranches: ["main"],
          concurrencyLimit: 1,
          version: 1,
        })

        // Tab 1 succeeds: updateMany matching version 1 returns count: 1
        mockTx.aiOfficeCloneProject.updateMany.mockResolvedValueOnce({ count: 1 })
        const res1 = await updateProjectService(
          "prj-1",
          { name: "Updated by Tab 1", expectedVersion: 1 },
          "user-1"
        )
        expect(res1).toBeDefined()

        // Tab 2 attempts to save with expectedVersion: 1, but DB is now version 2!
        mockTx.aiOfficeCloneProject.updateMany.mockResolvedValueOnce({ count: 0 })
        await expect(
          updateProjectService(
            "prj-1",
            { name: "Updated by Tab 2", expectedVersion: 1 },
            "user-2"
          )
        ).rejects.toThrow(ConcurrencyVersionError)
      })

      it("Hai tab lưu cùng version trên role: tab sau bị 409 ConcurrencyVersionError", async () => {
        const { updateProfileService } = await import("./service")

        mockTx.aiOfficeCloneAgentProfile.findUnique.mockResolvedValue({
          id: "prof-1",
          stage: "implementation",
          role: "developer",
          cli: "agy",
          model: "gemini-3.8-flash-high",
          effort: "high",
          version: 1,
        })

        // Tab 1 succeeds
        mockTx.aiOfficeCloneAgentProfile.updateMany.mockResolvedValueOnce({ count: 1 })
        const res1 = await updateProfileService(
          "prof-1",
          { model: "gemini-3.8-flash-medium", expectedVersion: 1 },
          "user-1"
        )
        expect(res1).toBeDefined()

        // Tab 2 fails with 409 because DB record is no longer version 1
        mockTx.aiOfficeCloneAgentProfile.updateMany.mockResolvedValueOnce({ count: 0 })
        await expect(
          updateProfileService(
            "prof-1",
            { model: "gemini-ultra", expectedVersion: 1 },
            "user-2"
          )
        ).rejects.toThrow(ConcurrencyVersionError)
      })

      it("Run đang chạy giữ nguyên profile snapshot bất biến", async () => {
        mockTx.aiOfficeCloneTask.findUniqueOrThrow.mockResolvedValueOnce({
          id: "task-1",
          projectId: "prj-1",
          state: "APPROVED",
          version: 1,
          planId: "plan-1",
          plan: { planVersion: 1, digest: activeDigest },
        })

        mockTx.aiOfficeCloneApproval.findMany.mockResolvedValueOnce([
          {
            id: "appr-1",
            digest: activeDigest,
            action: "approve",
            taskIds: ["task-1"],
          },
        ])

        mockTx.aiOfficeCloneTaskDependency.findMany.mockResolvedValueOnce([])
        mockTx.aiOfficeCloneTask.updateMany.mockResolvedValueOnce({ count: 1 })
        mockTx.aiOfficeCloneTask.findUniqueOrThrow.mockResolvedValueOnce({
          id: "task-1",
          state: "QUEUED",
          version: 2,
        })

        // Mock global profiles in DB
        mockTx.aiOfficeCloneAgentProfile.findMany.mockResolvedValue([
          {
            stage: "implementation",
            role: "developer",
            cli: "agy",
            model: "gemini-3.8-flash-high",
            effort: "high",
            skills: ["shadcn"],
            permissions: {},
            enabled: true,
            version: 1,
          },
        ])

        mockTx.aiOfficeCloneTaskRun.findUnique.mockResolvedValueOnce(null)
        mockTx.aiOfficeCloneTaskRun.findFirst.mockResolvedValueOnce(null)

        interface SavedRunInfo {
          profileSnapshot?: {
            profiles: Array<{ role: string; model: string }>
          }
        }
        let savedRunData: SavedRunInfo | null = null
        mockTx.aiOfficeCloneTaskRun.create.mockImplementationOnce(
          ({ data }: { data: SavedRunInfo }) => {
            savedRunData = data
            return Promise.resolve({
              id: "run-1",
              attempt: 1,
              profileSnapshot: data.profileSnapshot,
            })
          }
        )

        const outcome = await startTaskService({
          taskId: "task-1",
          actorId: "user-1",
          expectedVersion: 1,
          idempotencyKey: "key-snap-1",
        })

        expect(outcome.run).toBeDefined()
        expect(outcome.task).toBeDefined()
        // Snapshot was automatically captured into the task run
        expect(savedRunData).toBeDefined()
        const saved = savedRunData as unknown as SavedRunInfo
        expect(saved.profileSnapshot).toBeDefined()
        expect(saved.profileSnapshot?.profiles).toHaveLength(1)
        expect(saved.profileSnapshot?.profiles[0].role).toBe("developer")
        expect(saved.profileSnapshot?.profiles[0].model).toBe("gemini-3.8-flash-high")
      })

      it("deleteProjectService records audit log, deletes project, and does not record cascading event", async () => {
        const { deleteProjectService } = await import("./service")

        mockTx.aiOfficeCloneProject.findUnique.mockResolvedValueOnce({
          id: "prj-del-1",
          key: "del-key",
          name: "Project to Delete",
          repoRoot: "D:\\Claude-storage",
          defaultBranch: "main",
          protectedBranches: ["main"],
          concurrencyLimit: 1,
          version: 1,
        })

        mockTx.aiOfficeCloneProject.delete.mockResolvedValueOnce({
          id: "prj-del-1",
          key: "del-key",
        })

        const deleted = await deleteProjectService("prj-del-1", "admin-1")

        expect(deleted).toBeDefined()
        expect(deleted.id).toBe("prj-del-1")

        // Audit log was recorded
        expect(mockTx.aiOfficeCloneAuditLog.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              actor: "admin-1",
              action: "project.delete",
              target: "prj-del-1",
            }),
          })
        )

        // Project was deleted
        expect(mockTx.aiOfficeCloneProject.delete).toHaveBeenCalledWith({
          where: { id: "prj-del-1" },
        })

        // Critically: aiOfficeCloneEvent was NOT created for project.deleted to avoid FK violation rollback
        expect(mockTx.aiOfficeCloneEvent.create).not.toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              type: "project.deleted",
            }),
          })
        )
      })
    })
  })
