import { CAPABILITIES, actionDigest, type PermissionState } from "./execution-permissions"
import { capturePermissionSnapshots } from "./execution-permissions"
import { requireAiOfficeUser, verifyTaskAccess } from "./access"
vi.mock("./access", () => ({ requireAiOfficeUser: vi.fn(), verifyTaskAccess: vi.fn() }))
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { resolvePolicy, type PolicySnapshot } from "./policy"
import { resolveConfigPath } from "./skills"
import type { PrismaClient } from "@/generated/prisma/client"
import { type PrismaTransactionClient } from "./events"
import { FixCyclesExhaustedError } from "./verification"
import {
  ConcurrencyVersionError,
  DependencyCycleError,
  IdempotencyConflictError,
} from "./repository"
import { parseAndValidateTasksJson } from "./validation"
import {
  applyDependencyMapService,
  configureTaskPermissionsService,
  grantTaskPermissionService,
  revokeTaskPermissionService,
  approveDesignService,
  approvePlanService,
  ConcurrencyLimitExceededError,
  getTaskByKeyOrIdService,
  DesignApprovalMissingError,
  DesignDigestMismatchError,
  PlanDigestMismatchError,
  PlanVersionOutdatedError,
  PlanVersionSequenceError,
  removeDependencyService,
  retryTaskService,
  startTaskService,
  submitPlanService,
  TaskDependencyBlockedError,
  TaskDependencyLockedError,
  TaskDependencyNotFoundError,
  TaskMissingApprovalError,
  TaskSkillBlockedError,
  validateDependencyGraph,
} from "./service"

type MockFunction = ReturnType<typeof vi.fn>

interface MockTransaction {
  aiOfficeProject: Record<string, MockFunction>
  aiOfficeRequest: Record<string, MockFunction>
  aiOfficePlan: Record<string, MockFunction>
  aiOfficeTask: Record<string, MockFunction>
  aiOfficeTaskDependency: Record<string, MockFunction>
  aiOfficeTaskRun: Record<string, MockFunction>
  aiOfficeAgentRun: Record<string, MockFunction>
  aiOfficeApproval: Record<string, MockFunction>
  aiOfficeEvent: Record<string, MockFunction>
  aiOfficeAuditLog: Record<string, MockFunction>
  aiOfficeAgentProfile: Record<string, MockFunction>
  aiOfficeArtifact: Record<string, MockFunction>
  $executeRaw: MockFunction
  $queryRaw: MockFunction
}

const mockTx: MockTransaction = {
  aiOfficeProject: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "prj-1", version: 2 }),
    findMany: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  aiOfficeRequest: {
    create: vi.fn(),
    findUniqueOrThrow: vi.fn(),
  },
  aiOfficePlan: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    updateMany: vi.fn(),
  },
  aiOfficeTask: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    updateMany: vi.fn(),
    count: vi.fn().mockResolvedValue(0),
  },
  aiOfficeTaskDependency: {
    findMany: vi.fn(),
    upsert: vi.fn(),
  },
  aiOfficeAgentRun: { count: vi.fn().mockResolvedValue(0) },
  aiOfficeTaskRun: {
    create: vi.fn(),
    findUnique: vi.fn().mockResolvedValue(null),
    findFirst: vi.fn(),
  },
  aiOfficeApproval: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  aiOfficeEvent: {
    findFirst: vi.fn().mockResolvedValue(null),
    findMany: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue({
      id: BigInt(100),
      projectId: "prj-1",
      taskId: "task-1",
      type: "test",
      payload: {},
      createdAt: new Date(),
    }),
  },
  aiOfficeAuditLog: {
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
  aiOfficeAgentProfile: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "prof-1", version: 2 }),
    findFirst: vi.fn(),
    findMany: vi.fn().mockResolvedValue([]),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  aiOfficeArtifact: {
    findMany: vi.fn().mockResolvedValue([]),
    create: vi.fn(),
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

type RunData = { profileSnapshot: unknown; policySnapshot: { workflow: { id: string } } }

describe("AI Office Service Unit Tests (Core Acceptance Criteria)", () => {
  const activeDigest =
    "1111111111111111111111111111111111111111111111111111111111111111"
  const oldDigest =
    "0000000000000000000000000000000000000000000000000000000000000000"

  beforeEach(() => {
    mockTx.aiOfficeArtifact.findMany.mockReset().mockResolvedValue([])
  })

  it("duyệt digest cũ bị từ chối: should throw PlanDigestMismatchError when approval digest does not match active plan", async () => {
    mockTx.aiOfficePlan.findFirst.mockResolvedValueOnce({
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
    mockTx.aiOfficePlan.findFirst.mockResolvedValueOnce({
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
    mockTx.aiOfficeRequest.findUniqueOrThrow.mockResolvedValueOnce({
      id: "req-1",
      projectId: "prj-1",
    })
    mockTx.aiOfficePlan.findFirst.mockResolvedValueOnce({ planVersion: 1 })

    mockTx.aiOfficePlan.updateMany.mockResolvedValueOnce({ count: 1 })

    // Previously approved task
    mockTx.aiOfficeTask.findMany.mockResolvedValueOnce([
      { id: "task-1", state: "APPROVED", version: 1 },
    ])
    mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-1",
      state: "WAITING_APPROVAL",
      version: 2,
    })

    mockTx.aiOfficePlan.create.mockResolvedValueOnce({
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
    expect(mockTx.aiOfficeTask.updateMany).toHaveBeenCalledWith({
      where: { id: "task-1", version: 1 },
      data: expect.objectContaining({ state: "WAITING_APPROVAL" }),
    })
  })

  it("rejects a plan version that does not follow the latest version", async () => {
    mockTx.aiOfficeRequest.findUniqueOrThrow.mockResolvedValueOnce({
      id: "req-1",
      projectId: "prj-1",
    })
    mockTx.aiOfficePlan.findFirst.mockResolvedValueOnce({ planVersion: 3 })

    await expect(
      submitPlanService(
        { requestId: "req-1", planVersion: 2, digest: activeDigest },
        "planner-1"
      )
    ).rejects.toThrow(PlanVersionSequenceError)
  })

  it("start task checks: requires active approval before starting", async () => {
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      plan: { planVersion: 1, digest: activeDigest },
    })

    // No approval found
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([])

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
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-2",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      plan: { planVersion: 1, digest: activeDigest },
    })

    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([{
      id: "appr-1",
      digest: activeDigest,
      action: "approve",
      taskIds: ["task-2"],
    }])

    // Dependency task-1 is still in RUNNING (not COMPLETED)
    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([
      {
        taskId: "task-2",
        dependsOnTaskId: "task-1",
        dependsOnTask: { id: "task-1", state: "RUNNING" },
      },
    ])

    mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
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

  it("Start moves task to BLOCKED with issues when a stage skill is missing", async () => {
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-3",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      plan: { planVersion: 1, digest: activeDigest },
    })
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      { id: "appr-1", digest: activeDigest, action: "approve", taskIds: ["task-3"] },
    ])
    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])
    mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({ id: "task-3", state: "BLOCKED", version: 2 })
    mockTx.aiOfficeEvent.create.mockClear()
    mockTx.aiOfficeTaskRun.create.mockClear()
    mockTx.aiOfficeTask.updateMany.mockClear()

    const err = await startTaskService({
      taskId: "task-3",
      actorId: "user-1",
      expectedVersion: 1,
      idempotencyKey: "key-3",
      profileSnapshot: {
        profiles: [{ stage: "implementation", role: "developer", cli: "claude", enabled: true, skills: ["ghost-skill"] }],
      },
    }).catch((e) => e)

    expect(err).toBeInstanceOf(TaskSkillBlockedError)
    expect(err.issues).toEqual([expect.objectContaining({ skill: "ghost-skill", code: "missing" })])
    expect(mockTx.aiOfficeTask.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ state: "BLOCKED" }) })
    )
    const blocked = mockTx.aiOfficeEvent.create.mock.calls.find((c) => c[0].data.type === "task.blocked")
    expect(blocked?.[0].data.payload.issues).toHaveLength(1)
    expect(mockTx.aiOfficeTaskRun.create).not.toHaveBeenCalled()
  })

  it("pre-start skill check uses the scope-filtered profile skills", async () => {
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-scope-1",
      key: "TASK-1",
      title: "Backend task",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      requiresUi: false,
      plan: { id: "plan-1", planVersion: 1, digest: activeDigest, artifactDir: null },
    })
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      { id: "appr-1", digest: activeDigest, action: "approve", taskIds: ["task-scope-1"] },
    ])
    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])
    mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeTaskRun.create.mockResolvedValueOnce({ id: "run-scope-1", attempt: 1 })
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({ id: "task-scope-1", state: "QUEUED", version: 2 })

    const taskExecModule = await import("./task-execution")
    const execSpy = vi.spyOn(taskExecModule, "loadTaskExecution").mockResolvedValueOnce({
      key: "TASK-1",
      title: "Backend task",
      touchesBackend: true,
      requiresUi: false,
    } as never)

    const skillsModule = await import("./skills")
    const spy = vi.spyOn(skillsModule, "validateStageSkills").mockImplementation(async (args) => {
      if (args.skills.includes("shadcn")) {
        return { ok: false, issues: [{ skill: "shadcn", code: "missing" }] }
      }
      return { ok: true, resolved: [] }
    })

    try {
      const outcome = await startTaskService({
        taskId: "task-scope-1",
        actorId: "user-1",
        expectedVersion: 1,
        idempotencyKey: "key-scope-1",
        profileSnapshot: {
          profiles: [
            { stage: "implementation", role: "developer", cli: "claude", enabled: true, skills: ["shadcn"] },
          ],
        },
      })
      expect(outcome.task).toBeDefined()
    } finally {
      spy.mockRestore()
      execSpy.mockRestore()
    }
  })

  it("required rules failure rejects a new enforce run before queueing or creating it", async () => {
    const contextModule = await import("./run-context")
    const revision = vi.spyOn(contextModule, "readContextRevision").mockResolvedValue({ baseCommit: "a".repeat(40), inputTreeHash: "b".repeat(40), projectPrefix: "project" })
    const capture = vi.spyOn(contextModule, "captureRunContext").mockRejectedValue(new Error("Required rules exceed budget"))
    const executionModule = await import("./task-execution")
    const execution = vi.spyOn(executionModule, "loadTaskExecution").mockResolvedValueOnce(parseAndValidateTasksJson(JSON.stringify([
      { key: "TASK-1", title: "T", allowedFiles: ["project/app/new.ts"], tags: ["api"], productCases: ["payments"], risk: "high" },
    ]))[0])
    vi.stubEnv("AI_OFFICE_RULES_MODE", "on")
    mockTx.aiOfficeProject.findUnique.mockResolvedValueOnce({ key: "project", repoRoot: "/repo/project", concurrencyLimit: 1 })
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({ id: "blocked-rules", key: "TASK-1", title: "T", projectId: "prj-1", state: "APPROVED", version: 1, planId: "plan-1", plan: { id: "plan-1", planVersion: 1, digest: activeDigest } })
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([{ action: "approve", taskIds: ["blocked-rules"] }])
    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])
    mockTx.aiOfficeTaskRun.create.mockClear()
    mockTx.aiOfficeTask.updateMany.mockClear()
    try {
      await expect(startTaskService({ taskId: "blocked-rules", actorId: "user-1", expectedVersion: 1, idempotencyKey: "blocked-rules", profileSnapshot: { profiles: [] } })).rejects.toThrow(/budget/)
      expect(mockTx.aiOfficeTaskRun.create).not.toHaveBeenCalled()
      expect(mockTx.aiOfficeTask.updateMany).not.toHaveBeenCalled()
      expect(capture).toHaveBeenCalledWith(expect.objectContaining({ mode: "on", projectId: "prj-1", taskId: "blocked-rules", metadata: expect.objectContaining({ tags: ["api"], productCases: ["payments"], allowedFiles: ["project/app/new.ts"] }) }))
    } finally {
      revision.mockRestore(); capture.mockRestore(); execution.mockRestore(); vi.unstubAllEnvs()
    }
  })

  it("Start stores policySnapshot.policy in the run and keeps existing snapshot keys", async () => {
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-4", projectId: "prj-1", state: "APPROVED", version: 1, planId: "plan-1",
      plan: { planVersion: 1, digest: activeDigest },
    })
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      { id: "appr-1", digest: activeDigest, action: "approve", taskIds: ["task-4"] },
    ])
    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])
    mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({ id: "task-4", state: "QUEUED", version: 2 })
    mockTx.aiOfficeTaskRun.findUnique.mockResolvedValueOnce(null)
    mockTx.aiOfficeTaskRun.findFirst.mockResolvedValueOnce(null)
    mockTx.aiOfficeTaskRun.create.mockClear()
    let row: Record<string, unknown> | null = null
    mockTx.aiOfficeTaskRun.create.mockImplementationOnce(({ data }: { data: Record<string, unknown> }) => {
      row = data
      return Promise.resolve({ id: "run-4", attempt: 1, ...data })
    })

    await startTaskService({
      taskId: "task-4", actorId: "user-1", expectedVersion: 1, idempotencyKey: "key-4",
      profileSnapshot: { profiles: [] },
      policySnapshot: { workflow: { id: "wf-1" }, permissionSnapshots: { forged: { effective: [...CAPABILITIES] } } },
    })

    const saved = row as unknown as { policySnapshot: { workflow: unknown; policy: PolicySnapshot } }
    expect(saved.policySnapshot.workflow).toEqual({ id: "wf-1" })
    expect(saved.policySnapshot).toMatchObject({ permissionSnapshots: null, permissionsVerification: "legacy-unverified" })
    expect(saved.policySnapshot.policy.layers[0].layer).toBe("global")
    expect(saved.policySnapshot).toMatchObject({ schemaVersion: 1, runContext: {
      mode: "off", verification: "unverified", projectId: "prj-1", taskId: "task-4",
      permissionSnapshot: { enforcementMode: "prompt-only" },
    } })
    const byRole = (saved.policySnapshot as unknown as { rolePolicies: Record<string, PolicySnapshot> }).rolePolicies
    expect(byRole.auditor.layers.map((l) => l.source)).toEqual(["global.md", "security.md"])
    expect(byRole.developer.layers.map((l) => l.source)).toEqual(["global.md", "coding.md", "testing.md"])
    expect(byRole.auditor.layers[1].text).toContain("security")

    // A later rule change (temp copy of the rules) must not touch the stored row.
    const storedJson = JSON.stringify(saved.policySnapshot)
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rules-copy-"))
    try {
      const real = path.dirname(resolveConfigPath("rules/global.md"))
      for (const f of fs.readdirSync(real)) if (f.endsWith(".md")) fs.copyFileSync(path.join(real, f), path.join(tmp, f))
      fs.writeFileSync(path.join(tmp, "global.md"), "# changed")
      const changed = await resolvePolicy({ rulesDir: tmp, role: "developer" })
      expect(changed.sha256).not.toBe(saved.policySnapshot.policy.sha256)
      expect(JSON.stringify(saved.policySnapshot)).toBe(storedJson)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  it("UI task without design approval: Start 409 and developer runner never called", async () => {
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-ui-1",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-ui-1",
      plan: {
        id: "plan-ui-1",
        planVersion: 1,
        digest: activeDigest,
        request: {
          id: "req-ui-1",
          workflowId: "full-sdlc",
          requiresUi: true,
        },
      },
    })

    // Plan approval exists
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      {
        id: "appr-plan-1",
        digest: activeDigest,
        action: "approve",
        taskIds: ["task-ui-1"],
      },
    ])

    // Design approval query returns empty (no design approval)
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([])

    await expect(
      startTaskService({
        taskId: "task-ui-1",
        actorId: "user-1",
        expectedVersion: 1,
        idempotencyKey: "key-ui-1",
      })
    ).rejects.toThrow(DesignApprovalMissingError)

    // Verify task state was NOT moved to QUEUED and task run was NOT created
    expect(mockTx.aiOfficeTaskRun.create).not.toHaveBeenCalled()
  })

  it("design approval is invalidated by a new design digest", async () => {
    const oldDesignDigest = "2222222222222222222222222222222222222222222222222222222222222222"
    const newDesignDigest = "3333333333333333333333333333333333333333333333333333333333333333"

    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-ui-2",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-ui-2",
      plan: {
        id: "plan-ui-2",
        planVersion: 1,
        digest: activeDigest,
        request: {
          id: "req-ui-2",
          workflowId: "full-sdlc",
          requiresUi: true,
        },
      },
    })

    // Plan approval exists
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      {
        id: "appr-plan-2",
        digest: activeDigest,
        action: "approve",
        taskIds: ["task-ui-2"],
      },
    ])

    // Design approval exists with OLD digest
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      {
        id: "appr-design-1",
        digest: oldDesignDigest,
        action: "approve",
        taskIds: [],
      },
    ])

    // Artifacts in DB return updated design artifact with new sha256
    mockTx.aiOfficeArtifact.findMany.mockResolvedValueOnce([
      {
        path: "projects/PRJ/plans/PLAN-001/ux-spec.md",
        sha256: newDesignDigest,
      },
    ])

    await expect(
      startTaskService({
        taskId: "task-ui-2",
        actorId: "user-1",
        expectedVersion: 1,
        idempotencyKey: "key-ui-2",
      })
    ).rejects.toThrow(DesignApprovalMissingError)
  })

  it("approveDesignService records design approval and audit log", async () => {
    // Artifactux-spec.md:sha256 matching composite digest
    const artifactSha = "4444444444444444444444444444444444444444444444444444444444444444"
    const { createHash } = await import("node:crypto")
    const expectedDesignDigest = createHash("sha256").update(`ux-spec.md:${artifactSha}`).digest("hex")

    mockTx.aiOfficePlan.findUniqueOrThrow.mockResolvedValueOnce({
      id: "plan-design-1",
      requestId: "req-1",
      planVersion: 1,
      digest: activeDigest,
      request: { id: "req-1", projectId: "prj-1" },
    })

    // Return design artifact so computePlanDesignDigest does not return null
    mockTx.aiOfficeArtifact.findMany.mockResolvedValueOnce([
      { path: "projects/P/plans/PLAN-1/ux-spec.md", sha256: artifactSha },
    ])

    mockTx.aiOfficeApproval.create.mockResolvedValueOnce({
      id: "appr-design-created",
      scope: "design",
      targetId: "plan-design-1",
      planVersion: 1,
      digest: expectedDesignDigest,
      actorId: "user-1",
      channel: "web",
      action: "approve",
    })

    const result = await approveDesignService({
      planId: "plan-design-1",
      digest: expectedDesignDigest,
      actorId: "user-1",
      channel: "web",
    })

    expect(result.id).toBe("appr-design-created")
    expect(mockTx.aiOfficeApproval.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          scope: "design",
          targetId: "plan-design-1",
          digest: expectedDesignDigest,
        }),
      })
    )
    expect(mockTx.aiOfficeAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "design.approve",
          target: "plan-design-1",
        }),
      })
    )

    // Verify digest mismatch throws DesignDigestMismatchError
    mockTx.aiOfficePlan.findUniqueOrThrow.mockResolvedValueOnce({
      id: "plan-design-1",
      requestId: "req-1",
      planVersion: 1,
      digest: activeDigest,
      request: { id: "req-1", projectId: "prj-1" },
    })
    mockTx.aiOfficeArtifact.findMany.mockResolvedValueOnce([
      { path: "projects/P/plans/PLAN-1/ux-spec.md", sha256: "5555555555555555555555555555555555555555555555555555555555555555" },
    ])
    await expect(
      approveDesignService({
        planId: "plan-design-1",
        digest: "6666666666666666666666666666666666666666666666666666666666666666",
        actorId: "user-1",
      })
    ).rejects.toThrow(DesignDigestMismatchError)
  })

  it("approveDesignService rejects when design artifacts are missing (DesignArtifactsMissingError)", async () => {
    mockTx.aiOfficePlan.findUniqueOrThrow.mockResolvedValueOnce({
      id: "plan-no-artifacts",
      requestId: "req-1",
      planVersion: 1,
      digest: activeDigest,
      request: { id: "req-1", projectId: "prj-1" },
    })
    mockTx.aiOfficeArtifact.findMany.mockResolvedValueOnce([])

    const { DesignArtifactsMissingError } = (await import("./service")) as unknown as {
      DesignArtifactsMissingError: new (id: string) => Error
    }

    await expect(
      approveDesignService({
        planId: "plan-no-artifacts",
        digest: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        actorId: "user-1",
      })
    ).rejects.toThrow(DesignArtifactsMissingError)
  })

  it("approveDesignService throws when plan request has no projectId (no empty string fallback)", async () => {
    const artifactSha = "7777777777777777777777777777777777777777777777777777777777777777"
    const { createHash } = await import("node:crypto")
    const expectedDesignDigest = createHash("sha256").update(`ux-spec.md:${artifactSha}`).digest("hex")

    mockTx.aiOfficePlan.findUniqueOrThrow.mockResolvedValueOnce({
      id: "plan-no-prj",
      requestId: "req-no-prj",
      planVersion: 1,
      digest: activeDigest,
      request: null, // missing request / projectId
    })
    mockTx.aiOfficeArtifact.findMany.mockResolvedValueOnce([
      { path: "projects/P/plans/PLAN-1/ux-spec.md", sha256: artifactSha },
    ])

    await expect(
      approveDesignService({
        planId: "plan-no-prj",
        digest: expectedDesignDigest,
        actorId: "user-1",
      })
    ).rejects.toThrow(/projectId/i)
  })

  it("startTaskService rejects when loadWorkflows throws or workflow is unknown", async () => {
    // 1. Unknown workflow
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-unknown-wf",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      plan: {
        id: "plan-1",
        planVersion: 1,
        digest: activeDigest,
        request: {
          id: "req-1",
          workflowId: "non-existent-workflow-xyz",
          requiresUi: false,
        },
      },
    })
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      { id: "appr-1", digest: activeDigest, action: "approve", taskIds: ["task-unknown-wf"] },
    ])

    await expect(
      startTaskService({
        taskId: "task-unknown-wf",
        actorId: "user-1",
        expectedVersion: 1,
        idempotencyKey: "k1",
      })
    ).rejects.toThrow(/workflow/i)
  })

  it("task.workflowId set → that workflow is used (overriding request.workflowId)", async () => {
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-wf-set",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      workflowId: "small-change",
      requiresUi: false,
      plan: {
        id: "plan-1",
        planVersion: 1,
        digest: activeDigest,
        request: {
          id: "req-1",
          workflowId: "backend-feature",
          requiresUi: false,
        },
      },
    })
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      { id: "appr-1", digest: activeDigest, action: "approve", taskIds: ["task-wf-set"] },
    ])
    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])
    mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-wf-set",
      state: "QUEUED",
      version: 2,
    })
    mockTx.aiOfficeAgentProfile.findMany.mockResolvedValue([])
    mockTx.aiOfficeTaskRun.findUnique.mockResolvedValueOnce(null)
    mockTx.aiOfficeTaskRun.findFirst.mockResolvedValueOnce(null)

    let createdRunData: RunData | null = null
    mockTx.aiOfficeTaskRun.create.mockImplementationOnce(({ data }: { data: RunData }) => {
      createdRunData = data
      return Promise.resolve({
        id: "run-wf-set",
        attempt: 1,
        profileSnapshot: data.profileSnapshot,
        policySnapshot: data.policySnapshot,
      })
    })

    const outcome = await startTaskService({
      taskId: "task-wf-set",
      actorId: "user-1",
      expectedVersion: 1,
      idempotencyKey: "k-wf-set",
    })

    expect(outcome.run).toBeDefined()
    expect(createdRunData!.policySnapshot.workflow.id).toBe("small-change")
  })

  it("task.workflowId null → request workflowId used", async () => {
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-wf-null",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      workflowId: null,
      requiresUi: false,
      plan: {
        id: "plan-1",
        planVersion: 1,
        digest: activeDigest,
        request: {
          id: "req-1",
          workflowId: "small-change",
          requiresUi: false,
        },
      },
    })
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      { id: "appr-1", digest: activeDigest, action: "approve", taskIds: ["task-wf-null"] },
    ])
    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])
    mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-wf-null",
      state: "QUEUED",
      version: 2,
    })
    mockTx.aiOfficeAgentProfile.findMany.mockResolvedValue([])
    mockTx.aiOfficeTaskRun.findUnique.mockResolvedValueOnce(null)
    mockTx.aiOfficeTaskRun.findFirst.mockResolvedValueOnce(null)

    let createdRunData: RunData | null = null
    mockTx.aiOfficeTaskRun.create.mockImplementationOnce(({ data }: { data: RunData }) => {
      createdRunData = data
      return Promise.resolve({
        id: "run-wf-null",
        attempt: 1,
        profileSnapshot: data.profileSnapshot,
        policySnapshot: data.policySnapshot,
      })
    })

    const outcome = await startTaskService({
      taskId: "task-wf-null",
      actorId: "user-1",
      expectedVersion: 1,
      idempotencyKey: "k-wf-null",
    })

    expect(outcome.run).toBeDefined()
    expect(createdRunData!.policySnapshot.workflow.id).toBe("small-change")
  })

  it("task.requiresUi false overrides request true in startTaskService (skips design approval check)", async () => {
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-requires-ui-override",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      workflowId: "full-sdlc",
      requiresUi: false,
      plan: {
        id: "plan-1",
        planVersion: 1,
        digest: activeDigest,
        request: {
          id: "req-1",
          workflowId: "full-sdlc",
          requiresUi: true,
        },
      },
    })
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      { id: "appr-1", digest: activeDigest, action: "approve", taskIds: ["task-requires-ui-override"] },
    ])
    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])
    mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-requires-ui-override",
      state: "QUEUED",
      version: 2,
    })
    mockTx.aiOfficeAgentProfile.findMany.mockResolvedValue([])
    mockTx.aiOfficeTaskRun.findUnique.mockResolvedValueOnce(null)
    mockTx.aiOfficeTaskRun.findFirst.mockResolvedValueOnce(null)

    mockTx.aiOfficeTaskRun.create.mockResolvedValueOnce({
      id: "run-requires-ui-override",
      attempt: 1,
    })

    const outcome = await startTaskService({
      taskId: "task-requires-ui-override",
      actorId: "user-1",
      expectedVersion: 1,
      idempotencyKey: "k-requires-ui-override",
    })

    expect(outcome.run).toBeDefined()
    expect(outcome.task).toBeDefined()
  })

  it("startTaskService throws DesignApprovalMissingError when UI task has design approval but no design artifacts", async () => {
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-ui-no-art",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-ui-no-art",
      plan: {
        id: "plan-ui-no-art",
        planVersion: 1,
        digest: activeDigest,
        request: {
          id: "req-ui-no-art",
          workflowId: "full-sdlc",
          requiresUi: true,
        },
      },
    })

    // Plan approval exists
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      { id: "appr-plan", digest: activeDigest, action: "approve", taskIds: ["task-ui-no-art"] },
    ])

    // Design approval exists
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      { id: "appr-design", digest: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", action: "approve", taskIds: [] },
    ])

    // Artifacts in DB return empty (no design artifacts)
    mockTx.aiOfficeArtifact.findMany.mockResolvedValueOnce([])

    await expect(
      startTaskService({
        taskId: "task-ui-no-art",
        actorId: "user-1",
        expectedVersion: 1,
        idempotencyKey: "k-ui-no-art",
      })
    ).rejects.toThrow(DesignApprovalMissingError)
  })

  it("start đồng thời hai lần chỉ có một run: concurrent start fails on version mismatch or idempotency conflict", async () => {
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-1",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      plan: { planVersion: 1, digest: activeDigest },
    })

    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([{
      id: "appr-1",
      digest: activeDigest,
      action: "approve",
      taskIds: ["task-1"],
    }])

    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])

    // Simulated optimistic lock failure (another concurrent turn already incremented version)
    mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 0 })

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
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-1",
      projectId: "prj-1",
      state: "APPROVED",
      version: 1,
      planId: "plan-1",
      plan: { planVersion: 1, digest: activeDigest },
    })

    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([{
      id: "appr-1",
      digest: activeDigest,
      action: "approve",
      taskIds: ["task-1"],
    }])

    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])
    mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
      id: "task-1",
      state: "QUEUED",
      version: 2,
    })

    // Existing run with same idempotency key
    mockTx.aiOfficeTaskRun.findUnique.mockResolvedValueOnce({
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

    it("start task blocks when project concurrency limit is reached", async () => {
      mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
        id: "task-1",
        projectId: "prj-1",
        state: "APPROVED",
        version: 1,
        planId: "plan-1",
        plan: { planVersion: 1, digest: activeDigest },
      })

      mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
        {
          id: "appr-1",
          digest: activeDigest,
          action: "approve",
          taskIds: ["task-1"],
        },
      ])

      mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])

      // Project concurrency limit is 1, and 1 task is already active
      mockTx.aiOfficeProject.findUnique.mockResolvedValueOnce({
        id: "prj-1",
        concurrencyLimit: 1,
      })
      mockTx.aiOfficeTask.count.mockResolvedValueOnce(1)

      await expect(
        startTaskService({
          taskId: "task-1",
          actorId: "user-1",
          expectedVersion: 1,
          idempotencyKey: "key-concurrency-1",
        })
      ).rejects.toThrow(ConcurrencyLimitExceededError)
    })

    it("tái hiện Start song song bằng Promise.all: project row lock tuần tự hóa hai transaction thực tế, chỉ một task chiếm slot khi concurrencyLimit = 1", async () => {
      const limit = 1
      const activeTasks = new Set<string>()

      // Harness mô phỏng cơ chế khóa hàng PostgreSQL (SELECT ... FOR UPDATE) trên project row
      class ProjectRowLockManager {
        private currentLock: Promise<void> | null = null
        private releaseLock: (() => void) | null = null

        async acquireLock(projectId: string): Promise<void> {
          if (!projectId) return
          while (this.currentLock) {
            await this.currentLock
          }
          this.currentLock = new Promise<void>((resolve) => {
            this.releaseLock = () => {
              this.currentLock = null
              resolve()
            }
          })
        }

        release(): void {
          if (this.releaseLock) {
            const release = this.releaseLock
            this.releaseLock = null
            release()
          }
        }
      }

      const lockManager = new ProjectRowLockManager()

      // Tạo transaction client độc lập cho mỗi lệnh Start song song
      const createTx = () => {
        let holdsLock = false

        const tx = {
          ...mockTx,
          $queryRaw: vi.fn().mockImplementation(async (strings: TemplateStringsArray | string, ...values: unknown[]) => {
            const sql = typeof strings === "string" ? strings : Array.isArray(strings) ? strings.join(" ") : ""
            if (sql.includes("FOR UPDATE") || sql.includes("ai_office_projects")) {
              const projectId = (values[0] as string) || "prj-1"
              await lockManager.acquireLock(projectId)
              holdsLock = true
              return [{ id: projectId, concurrency_limit: limit }]
            }
            return []
          }),
          aiOfficeProject: {
            ...mockTx.aiOfficeProject,
            findUnique: vi.fn().mockResolvedValue({ id: "prj-1", concurrencyLimit: limit }),
          },
          aiOfficeTask: {
            ...mockTx.aiOfficeTask,
            findUniqueOrThrow: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => ({
              id: where.id,
              projectId: "prj-1",
              state: "APPROVED",
              version: 1,
              planId: "plan-1",
              plan: { planVersion: 1, digest: activeDigest },
            })),
            count: vi.fn().mockImplementation(async () => {
              // Delay nhỏ mô phỏng transaction IO thực tế khi đang giữ lock
              await new Promise((r) => setTimeout(r, 15))
              return activeTasks.size
            }),
            updateMany: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => {
              activeTasks.add(where.id)
              return { count: 1 }
            }),
          },
          aiOfficeApproval: {
            findMany: vi.fn().mockResolvedValue([
              { id: "appr-1", digest: activeDigest, action: "approve", taskIds: ["task-1", "task-2"] },
            ]),
          },
          aiOfficeTaskDependency: { findMany: vi.fn().mockResolvedValue([]) },
          aiOfficeAgentProfile: { findMany: vi.fn().mockResolvedValue([]) },
          aiOfficeTaskRun: {
            findUnique: vi.fn().mockResolvedValue(null),
            findFirst: vi.fn().mockResolvedValue(null),
            create: vi.fn().mockImplementation(async ({ data }: { data: { taskId: string; [key: string]: unknown } }) => ({
              id: `run-${data.taskId}`,
              ...data,
              attempt: 1,
            })),
          },
          aiOfficeAuditLog: { create: vi.fn().mockResolvedValue({}) },
          aiOfficeEvent: { create: vi.fn().mockResolvedValue({ id: BigInt(1) }), findMany: vi.fn().mockResolvedValue([]) },
        }

        return {
          tx,
          cleanup: () => {
            if (holdsLock) {
              lockManager.release()
            }
          },
        }
      }

      const mockDb = {
        $transaction: vi.fn().mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => {
          const { tx, cleanup } = createTx()
          try {
            return await cb(tx)
          } finally {
            cleanup()
          }
        }),
      }

      // Gọi đồng thời 2 lệnh Start bằng Promise.allSettled
      const [res1, res2] = await Promise.allSettled([
        startTaskService(
          { taskId: "task-1", actorId: "user-1", expectedVersion: 1, idempotencyKey: "key-task-1" },
          mockDb as unknown as PrismaClient
        ),
        startTaskService(
          { taskId: "task-2", actorId: "user-2", expectedVersion: 1, idempotencyKey: "key-task-2" },
          mockDb as unknown as PrismaClient
        ),
      ])

      const fulfilled = [res1, res2].filter((r) => r.status === "fulfilled")
      const rejected = [res1, res2].filter((r) => r.status === "rejected")

      // Đúng 1 task chiếm slot và 1 task bị từ chối
      expect(fulfilled).toHaveLength(1)
      expect(rejected).toHaveLength(1)

      const rejectionReason = (rejected[0] as PromiseRejectedResult).reason
      expect(rejectionReason).toBeInstanceOf(ConcurrencyLimitExceededError)
      expect(rejectionReason.message).toContain("Project 'prj-1' concurrency limit reached")

      // Tổng số active tasks trong database luôn giữ đúng <= limit = 1
      expect(activeTasks.size).toBe(1)
    })

    it("chứng minh sự cần thiết của project row lock: nếu không có khóa hàng tuần tự hóa, hai Start song song có thể race vượt limit", async () => {
      const limit = 1
      const activeTasks = new Set<string>()

      // Mô phỏng race condition khi 2 transaction đọc count đồng thời trước khi ghi
      let countReadCount = 0
      const txWithRace = {
        ...mockTx,
        $queryRaw: vi.fn().mockResolvedValue([]),
        aiOfficeProject: {
          ...mockTx.aiOfficeProject,
          findUnique: vi.fn().mockResolvedValue({ id: "prj-1", concurrencyLimit: limit }),
        },
        aiOfficeTask: {
          ...mockTx.aiOfficeTask,
          findUniqueOrThrow: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => ({
            id: where.id,
            projectId: "prj-1",
            state: "APPROVED",
            version: 1,
            planId: "plan-1",
            plan: { planVersion: 1, digest: activeDigest },
          })),
          count: vi.fn().mockImplementation(async () => {
            countReadCount++
            // Cả hai lệnh đọc count đều thấy 0 trước khi bất kỳ lệnh nào commit
            return 0
          }),
          updateMany: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => {
            activeTasks.add(where.id)
            return { count: 1 }
          }),
        },
        aiOfficeApproval: {
          findMany: vi.fn().mockResolvedValue([
            { id: "appr-1", digest: activeDigest, action: "approve", taskIds: ["task-1", "task-2"] },
          ]),
        },
        aiOfficeTaskDependency: { findMany: vi.fn().mockResolvedValue([]) },
        aiOfficeAgentProfile: { findMany: vi.fn().mockResolvedValue([]) },
        aiOfficeTaskRun: {
          findUnique: vi.fn().mockResolvedValue(null),
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockImplementation(async ({ data }: { data: { taskId: string; [key: string]: unknown } }) => ({
            id: `run-${data.taskId}`,
            ...data,
            attempt: 1,
          })),
        },
        aiOfficeAuditLog: { create: vi.fn().mockResolvedValue({}) },
        aiOfficeEvent: { create: vi.fn().mockResolvedValue({ id: BigInt(1) }), findMany: vi.fn().mockResolvedValue([]) },
      }

      const mockDbRace = {
        $transaction: vi.fn().mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => {
          return await cb(txWithRace)
        }),
      }

      // Khi không có khóa hàng tuần tự hóa, cả hai Start chạy song song đều đọc được activeCount = 0
      const results = await Promise.all([
        startTaskService(
          { taskId: "task-1", actorId: "user-1", expectedVersion: 1, idempotencyKey: "k1" },
          mockDbRace as unknown as PrismaClient
        ),
        startTaskService(
          { taskId: "task-2", actorId: "user-2", expectedVersion: 1, idempotencyKey: "k2" },
          mockDbRace as unknown as PrismaClient
        ),
      ])

      // Cả hai đều lọt qua và vượt quá limit (activeTasks.size = 2 > limit = 1)
      expect(results).toHaveLength(2)
      expect(activeTasks.size).toBe(2)
      expect(countReadCount).toBe(2)
    })

    it("fail-closed khi transaction client thiếu aiOfficeTask.count, không tự mặc định 0 để bỏ qua limit", async () => {
      const brokenTx = {
        ...mockTx,
        aiOfficeProject: {
          ...mockTx.aiOfficeProject,
          findUnique: vi.fn().mockResolvedValue({ id: "prj-1", concurrencyLimit: 1 }),
        },
        aiOfficeTask: {
          findUniqueOrThrow: vi.fn().mockResolvedValue({
            id: "task-1",
            projectId: "prj-1",
            state: "APPROVED",
            version: 1,
            planId: "plan-1",
            plan: { planVersion: 1, digest: activeDigest },
          }),
          count: undefined,
        },
        aiOfficeApproval: {
          findMany: vi.fn().mockResolvedValue([
            { id: "appr-1", digest: activeDigest, action: "approve", taskIds: ["task-1"] },
          ]),
        },
        aiOfficeTaskDependency: { findMany: vi.fn().mockResolvedValue([]) },
      }

      const mockDb = {
        $transaction: vi.fn().mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb(brokenTx)),
      }

      await expect(
        startTaskService(
          { taskId: "task-1", actorId: "user-1", expectedVersion: 1, idempotencyKey: "key-broken" },
          mockDb as unknown as PrismaClient
        )
      ).rejects.toThrow(/Transaction client must support aiOfficeTask.count/)
    })

    describe("T5 Project & Profile Concurrency & Snapshot Tests", () => {
      it("getEffectiveProfilesService gives project override rows their id so the editor updates instead of re-creating", async () => {
        const { getEffectiveProfilesService } = await import("./service")
        const row = (id: string, projectId: string | null, role: string, cli: string) => ({
          id, projectId, stage: "planning", role, cli, model: null, effort: null,
          skills: [], permissions: {}, enabled: true, version: 3,
        })
        mockTx.aiOfficeAgentProfile.findMany
          .mockResolvedValueOnce([row("g-1", null, "system-architect", "claude"), row("g-2", null, "developer", "agy")])
          .mockResolvedValueOnce([row("p-1", "prj-1", "system-architect", "codex")])

        const res = await getEffectiveProfilesService("prj-1")
        const byRole = Object.fromEntries(res.profiles.map((p) => [p.role, p]))
        expect(byRole["system-architect"]).toMatchObject({ source: "project", id: "p-1", projectId: "prj-1", cli: "codex" })
        expect(byRole["developer"].source).toBe("global")
        expect((byRole["developer"] as { id?: string }).id).toBeUndefined()
      })

      it("getEffectiveProfilesService without a project gives global rows their id (global editor must PUT, not POST)", async () => {
        const { getEffectiveProfilesService } = await import("./service")
        const row = (id: string, role: string) => ({
          id, projectId: null, stage: "planning", role, cli: "claude", model: null, effort: null,
          skills: [], permissions: {}, enabled: true, version: 4,
        })
        mockTx.aiOfficeAgentProfile.findMany.mockResolvedValueOnce([row("g-1", "system-architect"), row("g-2", "developer")])

        const res = await getEffectiveProfilesService(null)
        expect(res.profiles.map((p) => (p as { id?: string }).id).sort()).toEqual(["g-1", "g-2"])
        expect(res.profiles.every((p) => (p as { projectId?: string | null }).projectId === null)).toBe(true)
      })

      it("Hai tab lưu cùng version trên project: tab sau bị 409 ConcurrencyVersionError", async () => {
        const { updateProjectService } = await import("./service")

        // First tab loads project at version 1
        mockTx.aiOfficeProject.findUnique.mockResolvedValue({
          id: "prj-1",
          name: "Project Initial",
          repoRoot: "D:\\Claude-storage",
          defaultBranch: "main",
          protectedBranches: ["main"],
          concurrencyLimit: 1,
          version: 1,
        })

        // Tab 1 succeeds: updateMany matching version 1 returns count: 1
        mockTx.aiOfficeProject.updateMany.mockResolvedValueOnce({ count: 1 })
        const res1 = await updateProjectService(
          "prj-1",
          { name: "Updated by Tab 1", expectedVersion: 1 },
          "user-1"
        )
        expect(res1).toBeDefined()

        // Tab 2 attempts to save with expectedVersion: 1, but DB is now version 2!
        mockTx.aiOfficeProject.updateMany.mockResolvedValueOnce({ count: 0 })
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

        mockTx.aiOfficeAgentProfile.findUnique.mockResolvedValue({
          id: "prof-1",
          stage: "implementation",
          role: "developer",
          cli: "agy",
          model: "gemini-4-hydrogen-high",
          effort: "high",
          version: 1,
        })

        // Tab 1 succeeds
        mockTx.aiOfficeAgentProfile.updateMany.mockResolvedValueOnce({ count: 1 })
        const res1 = await updateProfileService(
          "prof-1",
          { model: "gemini-4-hydrogen-medium", expectedVersion: 1 },
          "user-1"
        )
        expect(res1).toBeDefined()

        // Tab 2 fails with 409 because DB record is no longer version 1
        mockTx.aiOfficeAgentProfile.updateMany.mockResolvedValueOnce({ count: 0 })
        await expect(
          updateProfileService(
            "prof-1",
            { model: "gemini-ultra", expectedVersion: 1 },
            "user-2"
          )
        ).rejects.toThrow(ConcurrencyVersionError)
      })

      it("Run đang chạy giữ nguyên profile snapshot bất biến", async () => {
        mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
          id: "task-1",
          projectId: "prj-1",
          state: "APPROVED",
          version: 1,
          planId: "plan-1",
          plan: { planVersion: 1, digest: activeDigest },
        })

        mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
          {
            id: "appr-1",
            digest: activeDigest,
            action: "approve",
            taskIds: ["task-1"],
          },
        ])

        mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])
        mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 1 })
        mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({
          id: "task-1",
          state: "QUEUED",
          version: 2,
        })

        // Mock global profiles in DB
        mockTx.aiOfficeAgentProfile.findMany.mockResolvedValue([
          {
            stage: "implementation",
            role: "developer",
            cli: "agy",
            model: "gemini-4-hydrogen-high",
            effort: "high",
            skills: ["shadcn"],
            permissions: {},
            enabled: true,
            version: 1,
          },
        ])

        mockTx.aiOfficeTaskRun.findUnique.mockResolvedValueOnce(null)
        mockTx.aiOfficeTaskRun.findFirst.mockResolvedValueOnce(null)

        interface SavedRunInfo {
          profileSnapshot?: {
            profiles: Array<{ role: string; model: string }>
          }
        }
        let savedRunData: SavedRunInfo | null = null
        mockTx.aiOfficeTaskRun.create.mockImplementationOnce(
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
        expect(saved.profileSnapshot?.profiles[0].model).toBe("gemini-4-hydrogen-high")
      })

      it("deleteProjectService records audit log, deletes project, and does not record cascading event", async () => {
        const { deleteProjectService } = await import("./service")

        mockTx.aiOfficeProject.findUnique.mockResolvedValueOnce({
          id: "prj-del-1",
          key: "del-key",
          name: "Project to Delete",
          repoRoot: "D:\\Claude-storage",
          defaultBranch: "main",
          protectedBranches: ["main"],
          concurrencyLimit: 1,
          version: 1,
        })

        mockTx.aiOfficeProject.delete.mockResolvedValueOnce({
          id: "prj-del-1",
          key: "del-key",
        })

        const deleted = await deleteProjectService("prj-del-1", "admin-1")

        expect(deleted).toBeDefined()
        expect(deleted.id).toBe("prj-del-1")

        // Audit log was recorded
        expect(mockTx.aiOfficeAuditLog.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              actor: "admin-1",
              action: "project.delete",
              target: "prj-del-1",
            }),
          })
        )

        // Project was deleted
        expect(mockTx.aiOfficeProject.delete).toHaveBeenCalledWith({
          where: { id: "prj-del-1" },
        })

        // Critically: aiOfficeEvent was NOT created for project.deleted to avoid FK violation rollback
        expect(mockTx.aiOfficeEvent.create).not.toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              type: "project.deleted",
            }),
          })
        )
      })
    })

    describe("getTaskByKeyOrIdService", () => {
      it("finds task by key or id with relations", async () => {
        const expectedTask = {
          id: "task-uuid-1",
          key: "TASK-1",
          title: "Test Task",
          plan: { id: "plan-1", planVersion: 1 },
          project: { id: "prj-1", key: "proj" },
          dependencies: [],
        }
        mockTx.aiOfficeTask.findFirst.mockResolvedValueOnce(expectedTask)

        const result = await getTaskByKeyOrIdService("TASK-1", {
          aiOfficeTask: mockTx.aiOfficeTask,
        } as unknown as PrismaClient)

        expect(result).toEqual(expectedTask)
        expect(mockTx.aiOfficeTask.findFirst).toHaveBeenCalledWith({
          where: {
            OR: [{ key: "TASK-1" }, { id: "TASK-1" }],
          },
          include: {
            plan: true,
            project: true,
            dependencies: {
              include: {
                dependsOnTask: true,
              },
            },
          },
        })
      })
    })

  it.each([["FAILED", "verification"], ["BLOCKED", "verification"], ["CANCELLED", "verification"], ["FAILED", "push"]])("retries %s from %s with a fresh workflow snapshot", async (state, stage) => {
    const digest = "a".repeat(64)
    mockTx.aiOfficeTask.findUniqueOrThrow
      .mockResolvedValueOnce({
        id: "retry-task", projectId: "prj-1", state, version: 4, planId: "plan-1",
        workflowId: "backend-feature", requiresUi: false,
        plan: { id: "plan-1", status: "active", planVersion: 1, digest, request: { workflowId: "backend-feature" } },
      })
      .mockResolvedValueOnce({ id: "retry-task", state: "QUEUED", version: 5 })
    mockTx.aiOfficeApproval.findMany.mockResolvedValueOnce([
      { action: "approve", taskIds: ["retry-task"] },
    ])
    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValueOnce([])
    mockTx.aiOfficeTask.updateMany.mockResolvedValueOnce({ count: 1 })
    mockTx.aiOfficeAgentProfile.findMany.mockResolvedValue([])
    mockTx.aiOfficeTaskRun.findUnique.mockResolvedValueOnce(null)
    mockTx.aiOfficeTaskRun.findFirst.mockResolvedValue({ id: "previous-run", attempt: 1 })
    mockTx.aiOfficeAgentRun.count.mockResolvedValueOnce(1)
    mockTx.aiOfficeEvent.findFirst.mockResolvedValueOnce({ payload: { stage } })
    mockTx.aiOfficeTaskRun.create.mockResolvedValueOnce({ id: "retry-run", attempt: 1 })

    const outcome = await retryTaskService("retry-task", 4, "user-1", "retry-key")

    expect(outcome.task.state).toBe("QUEUED")
    expect(mockTx.aiOfficeTaskRun.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        policySnapshot: expect.objectContaining({
          workflow: expect.objectContaining({ id: "backend-feature" }),
          retryCheckpoint: { stage, sourceRunId: "previous-run" },
          runContext: expect.objectContaining({ delta: { sourceRunId: "previous-run", added: [], removed: [], changed: [] } }),
        }),
      }),
    }))
  })

  it("retryTaskService starts a fresh fix-cycle budget even when the latest run used all of its own", async () => {
    mockTx.aiOfficeTask.findUniqueOrThrow.mockResolvedValueOnce({ id: "t1", projectId: "p1", state: "FAILED", version: 4 })
    mockTx.aiOfficeTaskRun.findFirst.mockResolvedValueOnce({ id: "run-1", attempt: 1 })
    mockTx.aiOfficeAgentRun.count.mockResolvedValueOnce(4)
    const err = await retryTaskService("t1", 4, "user-1", "k").catch((e: unknown) => e)
    expect(err).not.toBeInstanceOf(FixCyclesExhaustedError)
  })
})

describe("Cross-plan dependency map & removal services (fake Prisma)", () => {
  interface FakeTaskRow {
    id: string
    projectId: string
    key: string
    state: string
  }
  interface FakeDepRow {
    taskId: string
    dependsOnTaskId: string
  }
  interface FakeAuditRow {
    actor: string
    action: string
    target: string
    before: unknown
    after: unknown
  }

  function createFakeDb(seedTasks: FakeTaskRow[], seedDeps: FakeDepRow[] = []) {
    const project = { id: "prj-mekong", key: "mekong" }
    const tasks = [...seedTasks]
    let deps = [...seedDeps]
    let audits: FakeAuditRow[] = []
    let seq = 0

    const buildTx = () => ({
      aiOfficeProject: {
        findUnique: async ({ where }: { where: { key?: string; id?: string } }) =>
          where.key === project.key || where.id === project.id ? project : null,
      },
      aiOfficeTask: {
        findMany: async ({
          where,
        }: {
          where: { projectId: string; key?: { in: string[] } }
        }) => {
          const wanted = where.key?.in.map((k) => k.toUpperCase())
          return tasks.filter(
            (t) =>
              t.projectId === where.projectId &&
              (!wanted || wanted.includes(t.key.toUpperCase()))
          )
        },
        findUnique: async ({ where }: { where: { id: string } }) =>
          tasks.find((t) => t.id === where.id) ?? null,
        findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
          const found = tasks.find((t) => t.id === where.id)
          if (!found) throw new Error(`Task '${where.id}' not found.`)
          return found
        },
      },
      aiOfficeTaskDependency: {
        findMany: async ({
          where,
        }: {
          where: { taskId: string | { in: string[] } }
        }) => {
          if (typeof where.taskId === "string") {
            return deps.filter((d) => d.taskId === where.taskId)
          }
          const ids = new Set(where.taskId.in)
          return deps.filter((d) => ids.has(d.taskId))
        },
        findUnique: async ({
          where,
        }: {
          where: { taskId_dependsOnTaskId: { taskId: string; dependsOnTaskId: string } }
        }) =>
          deps.find(
            (d) =>
              d.taskId === where.taskId_dependsOnTaskId.taskId &&
              d.dependsOnTaskId === where.taskId_dependsOnTaskId.dependsOnTaskId
          ) ?? null,
        upsert: async ({
          create,
        }: {
          create: { taskId: string; dependsOnTaskId: string }
        }) => {
          const existing = deps.find(
            (d) => d.taskId === create.taskId && d.dependsOnTaskId === create.dependsOnTaskId
          )
          if (existing) return existing
          deps.push(create)
          return create
        },
        delete: async ({
          where,
        }: {
          where: { taskId_dependsOnTaskId: { taskId: string; dependsOnTaskId: string } }
        }) => {
          const idx = deps.findIndex(
            (d) =>
              d.taskId === where.taskId_dependsOnTaskId.taskId &&
              d.dependsOnTaskId === where.taskId_dependsOnTaskId.dependsOnTaskId
          )
          if (idx === -1) throw new Error("Not found")
          const [removed] = deps.splice(idx, 1)
          return removed
        },
      },
      aiOfficeAuditLog: {
        create: async ({ data }: { data: FakeAuditRow }) => {
          const row = { id: `audit-${++seq}`, createdAt: new Date(), ...data }
          audits.push(row)
          return row
        },
      },
      aiOfficeEvent: {
        create: async ({ data }: { data: Record<string, unknown> }) => ({
          id: BigInt(++seq),
          createdAt: new Date(),
          ...data,
        }),
      },
      $executeRaw: async () => 1,
    })

    const client = {
      $transaction: async <T>(cb: (tx: unknown) => Promise<T>): Promise<T> => {
        const depsSnapshot = deps.map((d) => ({ ...d }))
        const auditsSnapshot = [...audits]
        try {
          return await cb(buildTx())
        } catch (err) {
          deps = depsSnapshot
          audits = auditsSnapshot
          throw err
        }
      },
    } as unknown as PrismaClient

    return {
      client,
      getDeps: () => deps,
      getAudits: () => audits,
    }
  }

  it("applyDependencyMapService adds edges, writes one audit log per task, and is idempotent on second run", async () => {
    const { client, getDeps, getAudits } = createFakeDb([
      { id: "t-201", projectId: "prj-mekong", key: "TASK-201", state: "COMPLETED" },
      { id: "t-301", projectId: "prj-mekong", key: "TASK-301", state: "WAITING_APPROVAL" },
      { id: "t-302", projectId: "prj-mekong", key: "TASK-302", state: "WAITING_APPROVAL" },
    ])

    const map = [
      { task: "TASK-301", dependsOn: ["TASK-201"] },
      { task: "TASK-302", dependsOn: ["TASK-201", "TASK-301"] },
    ]

    const first = await applyDependencyMapService("mekong", map, "admin-1", client)
    expect(first).toEqual({
      added: [
        { task: "TASK-301", dependsOn: ["TASK-201"] },
        { task: "TASK-302", dependsOn: ["TASK-201", "TASK-301"] },
      ],
      skipped: [],
    })
    expect(getDeps()).toHaveLength(3)
    expect(getAudits()).toHaveLength(2)
    expect(getAudits().map((a) => ({ action: a.action, target: a.target }))).toEqual([
      { action: "task.add_dependencies", target: "t-301" },
      { action: "task.add_dependencies", target: "t-302" },
    ])

    const second = await applyDependencyMapService("mekong", map, "admin-1", client)
    expect(second).toEqual({
      added: [],
      skipped: [
        { task: "TASK-301", dependsOn: ["TASK-201"] },
        { task: "TASK-302", dependsOn: ["TASK-201", "TASK-301"] },
      ],
    })
    expect(getDeps()).toHaveLength(3)
    expect(getAudits()).toHaveLength(2)
  })

  it("applyDependencyMapService rejects cycles and rolls back all writes", async () => {
    const { client, getDeps, getAudits } = createFakeDb(
      [
        { id: "t-1", projectId: "prj-mekong", key: "TASK-1", state: "APPROVED" },
        { id: "t-2", projectId: "prj-mekong", key: "TASK-2", state: "APPROVED" },
        { id: "t-3", projectId: "prj-mekong", key: "TASK-3", state: "APPROVED" },
      ],
      [{ taskId: "t-2", dependsOnTaskId: "t-1" }]
    )

    await expect(
      applyDependencyMapService(
        "mekong",
        [
          { task: "TASK-3", dependsOn: ["TASK-2"] },
          { task: "TASK-1", dependsOn: ["TASK-3"] },
        ],
        "admin-1",
        client
      )
    ).rejects.toThrow(DependencyCycleError)

    expect(getDeps()).toEqual([{ taskId: "t-2", dependsOnTaskId: "t-1" }])
    expect(getAudits()).toHaveLength(0)
  })

  it("applyDependencyMapService rejects unknown task keys before any write", async () => {
    const { client, getDeps, getAudits } = createFakeDb([
      { id: "t-1", projectId: "prj-mekong", key: "TASK-1", state: "APPROVED" },
    ])

    await expect(
      applyDependencyMapService(
        "mekong",
        [{ task: "TASK-1", dependsOn: ["TASK-999"] }],
        "admin-1",
        client
      )
    ).rejects.toThrow(/TASK-999/)

    expect(getDeps()).toHaveLength(0)
    expect(getAudits()).toHaveLength(0)
  })

  it("removeDependencyService removes edge and writes task.remove_dependency audit log", async () => {
    const { client, getDeps, getAudits } = createFakeDb(
      [
        { id: "t-1", projectId: "prj-mekong", key: "TASK-1", state: "COMPLETED" },
        { id: "t-2", projectId: "prj-mekong", key: "TASK-2", state: "WAITING_APPROVAL" },
      ],
      [{ taskId: "t-2", dependsOnTaskId: "t-1" }]
    )

    const removed = await removeDependencyService("t-2", "t-1", "admin-1", client)
    expect(removed).toEqual({ taskId: "t-2", dependsOnTaskId: "t-1" })
    expect(getDeps()).toHaveLength(0)
    expect(getAudits()).toHaveLength(1)
    expect(getAudits()[0]).toMatchObject({
      actor: "admin-1",
      action: "task.remove_dependency",
      target: "t-2",
      before: { dependsOnTaskId: "t-1" },
    })
  })

  it.each(["RUNNING", "COMPLETED"])(
    "removeDependencyService refuses to remove edge when task is %s",
    async (state) => {
      const { client, getDeps } = createFakeDb(
        [
          { id: "t-1", projectId: "prj-mekong", key: "TASK-1", state: "COMPLETED" },
          { id: "t-2", projectId: "prj-mekong", key: "TASK-2", state },
        ],
        [{ taskId: "t-2", dependsOnTaskId: "t-1" }]
      )

      await expect(
        removeDependencyService("t-2", "t-1", "admin-1", client)
      ).rejects.toThrow(TaskDependencyLockedError)
      expect(getDeps()).toHaveLength(1)
    }
  )

  it("removeDependencyService throws TaskDependencyNotFoundError when edge does not exist", async () => {
    const { client } = createFakeDb([
      { id: "t-1", projectId: "prj-mekong", key: "TASK-1", state: "COMPLETED" },
      { id: "t-2", projectId: "prj-mekong", key: "TASK-2", state: "APPROVED" },
    ])

    await expect(
      removeDependencyService("t-2", "t-1", "admin-1", client)
    ).rejects.toThrow(TaskDependencyNotFoundError)
  })

  it("validateDependencyGraph detects unknown keys and cycles cleanly", () => {
    expect(() =>
      validateDependencyGraph({
        knownKeys: ["TASK-1", "TASK-2"],
        existingEdges: [{ task: "TASK-2", dependsOn: "TASK-1" }],
        newEntries: [{ task: "TASK-1", dependsOn: ["TASK-2"] }],
      })
    ).toThrow(/Cyclic dependency/)

    expect(() =>
      validateDependencyGraph({
        knownKeys: ["TASK-1"],
        existingEdges: [],
        newEntries: [{ task: "TASK-1", dependsOn: ["TASK-404"] }],
      })
    ).toThrow(/TASK-404/)
  })

  it("validates mekong-contractors cross-plan-dependencies.json against all plans/*/tasks.json with no cycles or missing keys", () => {
    const plansDir = path.resolve(process.cwd(), "../../mekong-contractors/ai-office-plans")
    const crossMapPath = path.join(plansDir, "cross-plan-dependencies.json")
    const crossMap = JSON.parse(fs.readFileSync(crossMapPath, "utf8")) as Array<{
      task: string
      dependsOn: string[]
    }>

    const knownKeys: string[] = []
    const existingEdges: Array<{ task: string; dependsOn: string }> = []

    for (const entry of fs.readdirSync(plansDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const tasksPath = path.join(plansDir, entry.name, "tasks.json")
      if (!fs.existsSync(tasksPath)) continue
      const tasks = parseAndValidateTasksJson(fs.readFileSync(tasksPath, "utf8"))
      for (const task of tasks) {
        knownKeys.push(task.key)
        for (const dep of task.dependencies) {
          existingEdges.push({ task: task.key, dependsOn: dep })
        }
      }
    }

    const result = validateDependencyGraph({
      knownKeys,
      existingEdges,
      newEntries: crossMap,
    })

    expect(result.added).toHaveLength(crossMap.length)
    expect(result.skipped).toEqual([])
  })
})

describe("trusted permission services", () => {
  beforeEach(() => {
    vi.mocked(requireAiOfficeUser).mockResolvedValue({ id: "session-human", role: "admin" } as never)
    vi.mocked(verifyTaskAccess).mockResolvedValue({ task: { id: "permission-task", projectId: "prj-1" }, project: { id: "prj-1" } } as never)
    mockTx.aiOfficeEvent.findMany.mockReset().mockResolvedValue([])
    mockTx.aiOfficeEvent.create.mockClear()
    mockTx.aiOfficeAuditLog.create.mockClear()
  })
  it("policy actor comes from the authenticated session, never a forged body actor", async () => {
    const input = { taskId: "permission-task", project: [...CAPABILITIES], task: [...CAPABILITIES], actorId: "agent" }
    const policy = await configureTaskPermissionsService(input)
    expect(policy.actorId).toBe("session-human")
    expect(mockTx.aiOfficeEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      type: "permissions.policy", payload: expect.objectContaining({ source: "authenticated-session", actorId: "session-human", policy }),
    }) }))
  })
  it("grant identity is server-bound and revocation is audited", async () => {
    const policy = { schemaVersion: 1, projectId: "prj-1", taskId: "permission-task", actorId: "session-human", project: [...CAPABILITIES], task: [...CAPABILITIES] }
    mockTx.aiOfficeEvent.findMany.mockResolvedValue([{ projectId: "prj-1", taskId: "permission-task", type: "permissions.policy", payload: { source: "authenticated-session", actorId: "session-human", policy } }])
    const grant = await grantTaskPermissionService({ taskId: "permission-task", stage: "git", role: "platform", capability: "git", action: "commit", target: "feature", actionDigest: "a".repeat(64), expiresAt: "2099-01-01T00:00:00Z" })
    expect(grant).toMatchObject({ actorId: "session-human", projectId: "prj-1", taskId: "permission-task" })
    await revokeTaskPermissionService({ taskId: "permission-task", grantId: grant.grantId })
    expect(mockTx.aiOfficeAuditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actor: "session-human", action: "permissions.revoked" }) }))
  })
  it("does not issue grants when task access is denied", async () => {
    vi.mocked(verifyTaskAccess).mockResolvedValueOnce({ error: Response.json({}, { status: 403 }) })
    await expect(configureTaskPermissionsService({ taskId: "permission-task", project: [...CAPABILITIES], task: [...CAPABILITIES] })).rejects.toThrow(/access denied/)
    expect(mockTx.aiOfficeEvent.create).not.toHaveBeenCalled()
  })
  it.each([false, true])("checks current grants before queueing (retry=%s)", async (retry) => {
    const state: PermissionState = { policy: { schemaVersion: 1, projectId: "prj-1", taskId: "permission-task", actorId: "session-human", project: [...CAPABILITIES], task: [...CAPABILITIES] }, grants: [], revoked: [] }
    const snapshot = capturePermissionSnapshots(state, [])["platform:setup"]
    const invocation = { capability: "start" as const, action: retry ? "task.retry" : "task.start", target: "permission-task", command: "pipeline", args: [retry ? "retry" : "start"], cwd: "/repo" }
    const grant = { schemaVersion: 1, ...snapshot.identity, grantId: "revoked", capability: "start", action: invocation.action, target: invocation.target, actionDigest: actionDigest(snapshot, invocation), expiresAt: "2099-01-01T00:00:00Z" }
    mockTx.aiOfficeEvent.findMany.mockImplementation(async ({ where }: { where: { type: unknown } }) => typeof where.type === "object" ? [
      { projectId: "prj-1", taskId: "permission-task", type: "permissions.policy", payload: { source: "authenticated-session", actorId: "session-human", policy: state.policy } },
      { projectId: "prj-1", taskId: "permission-task", type: "permissions.granted", payload: { source: "authenticated-session", actorId: "session-human", grant } },
      { projectId: "prj-1", taskId: "permission-task", type: "permissions.revoked", payload: { source: "authenticated-session", actorId: "session-human", grantId: "revoked" } },
    ] : [])
    mockTx.aiOfficeTask.findUniqueOrThrow.mockReset().mockResolvedValue({ id: "permission-task", projectId: "prj-1", state: retry ? "FAILED" : "APPROVED", version: 1, planId: "plan-1", workflowId: "small-change", plan: { status: "active", planVersion: 1, digest: "a".repeat(64) } })
    mockTx.aiOfficeApproval.findMany.mockResolvedValue([{ action: "approve", taskIds: ["permission-task"] }])
    mockTx.aiOfficeTaskDependency.findMany.mockResolvedValue([])
    mockTx.aiOfficeTaskRun.findFirst.mockResolvedValue(null)
    mockTx.aiOfficeProject.findUnique.mockResolvedValue({ repoRoot: "/repo", key: "proj", concurrencyLimit: 10 })
    mockTx.aiOfficeTask.count.mockResolvedValue(0)
    mockTx.aiOfficeAgentProfile.findMany.mockResolvedValue([])
    mockTx.aiOfficeTaskRun.create.mockClear()
    mockTx.aiOfficeTask.updateMany.mockClear()
    try {
      await expect(startTaskService({ taskId: "permission-task", actorId: "agent-forged", expectedVersion: 1, idempotencyKey: "permission-test", retry, profileSnapshot: { profiles: [] }, policySnapshot: { permissionSnapshots: null } })).rejects.toThrow(/current grant/)
      expect(mockTx.aiOfficeTaskRun.create).not.toHaveBeenCalled()
      expect(mockTx.aiOfficeTask.updateMany).not.toHaveBeenCalled()
    } finally {
      mockTx.aiOfficeEvent.findMany.mockReset().mockResolvedValue([])
    }
  })
})
