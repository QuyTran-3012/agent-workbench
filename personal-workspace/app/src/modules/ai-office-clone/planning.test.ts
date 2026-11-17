import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import * as fs from "node:fs"
import * as path from "node:path"
import * as os from "node:os"
import {
  runPlanningPipeline,
  PlanningSkillMissingError,
} from "./planning"
import { readArtifact } from "./artifacts"

const forced = vi.hoisted(() => ({ issue: null as null | { skill: string; code: string } }))
vi.mock("./skills", async (orig) => {
  const actual = await orig<typeof import("./skills")>()
  return {
    ...actual,
    validateStageSkills: (i: Parameters<typeof actual.validateStageSkills>[0]) =>
      forced.issue ? Promise.resolve({ ok: false as const, issues: [forced.issue] }) : actual.validateStageSkills(i),
  }
})
import { type PrismaClient } from "@/generated/prisma/client"

describe("ai-office-clone planning pipeline (T6)", () => {
  let tempBaseDir: string

  beforeEach(async () => {
    tempBaseDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ai-office-planning-test-"))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempBaseDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
    vi.restoreAllMocks()
  })

  it("executes requirements, planning and architecture stages, producing versioned plan and tasks", async () => {
    const mockRequest = {
      id: "req-1",
      projectId: "proj-1",
      title: "Add User Authentication",
      body: "Implement full JWT authentication with refresh tokens",
      workflowId: "full-sdlc",
      requiresUi: false,
      project: { id: "proj-1", key: "auth-service" },
    }

    const mockPlan = {
      id: "plan-1",
      requestId: "req-1",
      planVersion: 1,
      digest: "testdigest",
      status: "active",
    }

    const mockDb = {
      aiOfficeCloneRequest: {
        findUniqueOrThrow: vi.fn().mockResolvedValue(mockRequest),
      },
      aiOfficeClonePlan: {
        findFirst: vi.fn().mockResolvedValue(null), // next version = 1
        findUnique: vi.fn().mockResolvedValue({ id: "plan-1", request: { projectId: "proj-1" } }),
        create: vi.fn().mockResolvedValue(mockPlan),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      aiOfficeCloneAgentProfile: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      aiOfficeCloneTask: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockImplementation(({ where }) =>
          Promise.resolve({ id: where.id, projectId: "proj-1" })
        ),
        create: vi.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: `task-${data.key.toLowerCase()}`, ...data, version: 1 })
        ),
      },
      aiOfficeCloneTaskDependency: {
        upsert: vi.fn().mockResolvedValue({ taskId: "t2", dependsOnTaskId: "t1" }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      aiOfficeCloneArtifact: {
        create: vi.fn().mockResolvedValue({ id: "art-1" }),
      },
      aiOfficeCloneAuditLog: {
        create: vi.fn().mockResolvedValue({ id: "audit-1" }),
      },
      aiOfficeCloneEvent: {
        create: vi.fn().mockResolvedValue({
          id: BigInt(1),
          projectId: "proj-1",
          taskId: null,
          type: "test",
          payload: {},
          createdAt: new Date(),
        }),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
      $executeRaw: vi.fn().mockResolvedValue(1),
      $transaction: vi.fn().mockImplementation(async (callback) => {
        return callback(mockDb)
      }),
    }

    const result = await runPlanningPipeline("req-1", {
      db: mockDb as unknown as PrismaClient,
      artifactsRoot: tempBaseDir,
      actorId: "admin-user",
    })

    expect(result.planVersion).toBe(1)
    expect(result.digest).toMatch(/^[a-f0-9]{64}$/)
    expect(result.stages).toHaveLength(3)
    expect(result.stages.map((s) => s.stage)).toEqual([
      "requirements",
      "planning",
      "architecture",
    ])

    // Artifacts were written to disk
    expect(result.artifacts["requirements.md"]).toBeDefined()
    expect(result.artifacts["acceptance.md"]).toBeDefined()
    expect(result.artifacts["plan.md"]).toBeDefined()
    expect(result.artifacts["tasks.json"]).toBeDefined()
    expect(result.artifacts["architecture.md"]).toBeDefined()

    // Tasks were created in WAITING_APPROVAL state, NOT running
    expect(result.createdTasks).toHaveLength(2)
    expect(result.createdTasks[0].key).toBe("TASK-1")
    expect(result.createdTasks[1].key).toBe("TASK-2")
    expect(mockDb.aiOfficeCloneTask.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          state: "WAITING_APPROVAL",
        }),
      })
    )

    // Verify written content on disk
    const planRead = await readArtifact(
      tempBaseDir,
      "projects/auth-service/plans/PLAN-001/plan.md"
    )
    expect(planRead.content).toContain("Execution Plan: Add User Authentication")
  })

  it("blocks execution when a role profile requires unverified skills", async () => {
    const mockRequest = {
      id: "req-1",
      projectId: "proj-1",
      title: "Title",
      body: "Body",
      project: { id: "proj-1", key: "proj" },
    }

    const mockDb = {
      aiOfficeCloneRequest: {
        findUniqueOrThrow: vi.fn().mockResolvedValue(mockRequest),
      },
      aiOfficeClonePlan: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      aiOfficeCloneAgentProfile: {
        findMany: vi.fn().mockResolvedValue([
          {
            projectId: "proj-1",
            stage: "requirements",
            role: "requirement-analyst",
            cli: "claude",
            skills: ["unverified-malicious-skill"],
            enabled: true,
          },
        ]),
      },
    }

    await expect(
      runPlanningPipeline("req-1", {
        db: mockDb as unknown as PrismaClient,
        artifactsRoot: tempBaseDir,
      })
    ).rejects.toMatchObject({ name: "PlanningSkillMissingError", skillId: "unverified-malicious-skill", code: "missing" })
  })

  it("keeps the registry issue code (hash_mismatch) on the planning error", async () => {
    forced.issue = { skill: "shadcn", code: "hash_mismatch" }
    try {
      const mockDb = {
        aiOfficeClonePlan: { findFirst: vi.fn().mockResolvedValue(null) },
        aiOfficeCloneRequest: {
          findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "req-1", projectId: "proj-1", title: "T", body: "B", project: { id: "proj-1", key: "proj" } }),
        },
        aiOfficeCloneAgentProfile: {
          findMany: vi.fn().mockResolvedValue([
            { projectId: "proj-1", stage: "requirements", role: "requirement-analyst", cli: "claude", skills: ["shadcn"], enabled: true },
          ]),
        },
      }
      const err = await runPlanningPipeline("req-1", { db: mockDb as unknown as PrismaClient, artifactsRoot: tempBaseDir }).catch((e) => e)
      expect(err).toBeInstanceOf(PlanningSkillMissingError)
      expect(err).toMatchObject({ skillId: "shadcn", code: "hash_mismatch" })
    } finally {
      forced.issue = null
    }
  })

  it("falls back to safe simulated flow with gate notes when sandbox is unproven", async () => {
    const mockRequest = {
      id: "req-1",
      projectId: "proj-1",
      title: "Safe Fallback Task",
      body: "Body",
      project: { id: "proj-1", key: "proj" },
    }

    const mockPlan = {
      id: "plan-1",
      requestId: "req-1",
      planVersion: 1,
      digest: "digest",
    }

    const mockDb = {
      aiOfficeCloneRequest: {
        findUniqueOrThrow: vi.fn().mockResolvedValue(mockRequest),
      },
      aiOfficeClonePlan: {
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn().mockResolvedValue({ id: "plan-1", request: { projectId: "proj-1" } }),
        create: vi.fn().mockResolvedValue(mockPlan),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      aiOfficeCloneAgentProfile: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      aiOfficeCloneTask: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockImplementation(({ where }) =>
          Promise.resolve({ id: where.id, projectId: "proj-1" })
        ),
        create: vi.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: `task-${data.key}`, ...data, version: 1 })
        ),
      },
      aiOfficeCloneTaskDependency: {
        upsert: vi.fn().mockResolvedValue({}),
        findMany: vi.fn().mockResolvedValue([]),
      },
      aiOfficeCloneArtifact: { create: vi.fn().mockResolvedValue({}) },
      aiOfficeCloneAuditLog: { create: vi.fn().mockResolvedValue({}) },
      aiOfficeCloneEvent: {
        create: vi.fn().mockResolvedValue({
          id: BigInt(2),
          projectId: "proj-1",
          taskId: null,
          type: "test",
          payload: {},
          createdAt: new Date(),
        }),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
      $executeRaw: vi.fn().mockResolvedValue(1),
      $transaction: vi.fn().mockImplementation((cb) => cb(mockDb)),
    }

    // Requesting useRealCli without verified sandbox
    const result = await runPlanningPipeline("req-1", {
      db: mockDb as unknown as PrismaClient,
      artifactsRoot: tempBaseDir,
      useRealCli: true,
    })

    expect(result.stages[0].isSimulated).toBe(true)
    expect(result.stages[0].gateNotes?.[0]).toContain("REAL_CLI_BLOCKED")
    expect(result.stages[0].gateNotes?.[0]).toContain("Sandbox isolation unproven")
  })

  it("keeps isSimulated = true and records gateNotes even when sandbox is marked verified, preventing false real CLI claims", async () => {
    const originalVerified = process.env.AI_OFFICE_CLONE_REAL_SANDBOX_VERIFIED
    process.env.AI_OFFICE_CLONE_REAL_SANDBOX_VERIFIED = "true"

    try {
      const mockRequest = {
        id: "req-1",
        projectId: "proj-1",
        title: "Verified Sandbox Request",
        body: "Body",
        project: { id: "proj-1", key: "proj" },
      }

      const mockPlan = {
        id: "plan-1",
        requestId: "req-1",
        planVersion: 1,
        digest: "digest",
      }

      const mockDb = {
        aiOfficeCloneRequest: {
          findUniqueOrThrow: vi.fn().mockResolvedValue(mockRequest),
        },
        aiOfficeClonePlan: {
          findFirst: vi.fn().mockResolvedValue(null),
          findUnique: vi.fn().mockResolvedValue({ id: "plan-1", request: { projectId: "proj-1" } }),
          create: vi.fn().mockResolvedValue(mockPlan),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        },
        aiOfficeCloneAgentProfile: {
          findMany: vi.fn().mockResolvedValue([]),
        },
        aiOfficeCloneCliCheck: {
          findFirst: vi.fn().mockResolvedValue({
            binaryPath: "/usr/bin/claude",
            status: "ok",
            authOk: true,
            version: "1.0.0",
            expectedVersion: "1.0.0",
          }),
        },
        aiOfficeCloneTask: {
          findMany: vi.fn().mockResolvedValue([]),
          findUnique: vi.fn().mockImplementation(({ where }) =>
            Promise.resolve({ id: where.id, projectId: "proj-1" })
          ),
          create: vi.fn().mockImplementation(({ data }) =>
            Promise.resolve({ id: `task-${data.key}`, ...data, version: 1 })
          ),
        },
        aiOfficeCloneTaskDependency: {
          upsert: vi.fn().mockResolvedValue({}),
          findMany: vi.fn().mockResolvedValue([]),
        },
        aiOfficeCloneArtifact: { create: vi.fn().mockResolvedValue({}) },
        aiOfficeCloneAuditLog: { create: vi.fn().mockResolvedValue({}) },
        aiOfficeCloneEvent: {
          create: vi.fn().mockResolvedValue({
            id: BigInt(3),
            projectId: "proj-1",
            taskId: null,
            type: "test",
            payload: {},
            createdAt: new Date(),
          }),
        },
        $queryRaw: vi.fn().mockResolvedValue([]),
        $executeRaw: vi.fn().mockResolvedValue(1),
        $transaction: vi.fn().mockImplementation((cb) => cb(mockDb)),
      }

      const result = await runPlanningPipeline("req-1", {
        db: mockDb as unknown as PrismaClient,
        artifactsRoot: tempBaseDir,
        useRealCli: true,
      })

      // Must never claim real CLI execution when template artifacts were generated
      for (const stage of result.stages) {
        expect(stage.isSimulated).toBe(true)
        expect(stage.gateNotes).toBeDefined()
        expect(stage.gateNotes?.some((n) => n.includes("REAL_CLI_BLOCKED"))).toBe(true)
      }
    } finally {
      process.env.AI_OFFICE_CLONE_REAL_SANDBOX_VERIFIED = originalVerified
    }
  })
})
