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
  $executeRaw: MockFunction
  $queryRaw: MockFunction
}

const mockTx: MockTransaction = {
  aiOfficeCloneProject: {
    create: vi.fn(),
    findUnique: vi.fn(),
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
    findUnique: vi.fn(),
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
})
