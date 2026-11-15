import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import {
  addDependenciesService,
  approvePlanService,
  createProjectService,
  createRequestService,
  PlanDigestMismatchError,
  PlanVersionSequenceError,
  startTaskService,
  submitPlanService,
  TaskDependencyBlockedError,
  TaskMissingApprovalError,
} from "./service"
import {
  CrossProjectDependencyError,
  DependencyCycleError,
} from "./repository"

const hasTestDb = Boolean(process.env.DATABASE_URL_TEST)

describe.skipIf(!hasTestDb)(
  "AI Office Clone Database Transaction & Concurrency Integration Tests (personal_workspace_test)",
  () => {
    const runSuffix = randomUUID().slice(0, 8)
    const testOwnerId = `qa-owner-${runSuffix}`
    let projectId: string
    let otherProjectId: string
    let requestId: string

    const initialDigest =
      "2222222222222222222222222222222222222222222222222222222222222222"
    const newDigest =
      "3333333333333333333333333333333333333333333333333333333333333333"

    beforeAll(async () => {
      // Ensure test tables exist in personal_workspace_test without touching dev
      try {
        await prisma.$queryRaw`SELECT 1 FROM ai_office_clone_projects LIMIT 1`
      } catch {
        const migrationPath = resolve(
          __dirname,
          "../../../prisma/migrations/20261115183000_add_ai_office_clone_core/migration.sql"
        )
        const ddl = readFileSync(migrationPath, "utf-8")
        await prisma.$executeRawUnsafe(ddl)
      }

      const approvalTaskIdsColumn = await prisma.$queryRaw<Array<{ column_exists: boolean }>>`
        SELECT EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = current_schema()
            AND table_name = 'ai_office_clone_approvals'
            AND column_name = 'task_ids'
        ) AS column_exists
      `
      if (!approvalTaskIdsColumn[0]?.column_exists) {
        await prisma.$executeRaw`
          ALTER TABLE ai_office_clone_approvals
          ADD COLUMN IF NOT EXISTS task_ids JSONB NOT NULL DEFAULT '[]'
        `
      }

      // Create test user in test DB
      await prisma.user.create({
        data: {
          id: testOwnerId,
          name: "QA AI Office Clone Owner",
          email: `qa-clone-${runSuffix}@example.test`,
          role: "user",
        },
      })

      // Create primary project
      const project = await createProjectService(
        {
          key: `clone-${runSuffix}`,
          name: "Integration Test Project",
          repoRoot: "D:/test-repo",
          ownerId: testOwnerId,
        },
        testOwnerId
      )
      projectId = project.id

      // Create secondary project for cross-project tests
      const otherProject = await createProjectService(
        {
          key: `other-${runSuffix}`,
          name: "Other Project",
          repoRoot: "D:/other-repo",
          ownerId: testOwnerId,
        },
        testOwnerId
      )
      otherProjectId = otherProject.id

      // Create request
      const request = await createRequestService(
        {
          projectId,
          title: "Build SDLC Clone Module",
          body: "Full pipeline test request",
          createdBy: testOwnerId,
        },
        testOwnerId
      )
      requestId = request.id
    })

    afterAll(async () => {
      // Clean up in reverse dependency order
      try {
        await prisma.aiOfficeCloneApproval.deleteMany({
          where: { actorId: testOwnerId },
        })
        await prisma.aiOfficeCloneEvent.deleteMany({
          where: { projectId: { in: [projectId, otherProjectId] } },
        })
        await prisma.aiOfficeCloneAuditLog.deleteMany({
          where: { actor: testOwnerId },
        })
        await prisma.aiOfficeCloneProject.deleteMany({
          where: { id: { in: [projectId, otherProjectId] } },
        })
        await prisma.user.delete({
          where: { id: testOwnerId },
        })
      } catch {
        // Ignore cleanup errors during test suite teardown
      }
    })

    it("verifies approval requires exact active plan digest and rejects outdated digest", async () => {
      const plan = await submitPlanService(
        {
          requestId,
          planVersion: 1,
          digest: initialDigest,
        },
        testOwnerId
      )

      // Create task under plan
      const task = await prisma.aiOfficeCloneTask.create({
        data: {
          projectId,
          planId: plan.id,
          key: "TASK-1",
          title: "Core Schema Task",
          state: "WAITING_APPROVAL",
        },
      })
      const unselectedTask = await prisma.aiOfficeCloneTask.create({
        data: {
          projectId,
          planId: plan.id,
          key: "TASK-1B",
          title: "Unselected Task",
          state: "WAITING_APPROVAL",
        },
      })

      // Reject approval with wrong / stale digest
      await expect(
        approvePlanService({
          scope: "plan",
          targetId: plan.id,
          planVersion: 1,
          digest:
            "0000000000000000000000000000000000000000000000000000000000000000",
          taskIds: ["task-does-not-matter"],
          actorId: testOwnerId,
          channel: "web",
          action: "approve",
        })
      ).rejects.toThrow(PlanDigestMismatchError)

      // Approve with correct active digest succeeds
      const { approval, approvedTasks } = await approvePlanService({
        scope: "plan",
        targetId: plan.id,
        planVersion: 1,
        digest: initialDigest,
        taskIds: [task.id],
        actorId: testOwnerId,
        channel: "web",
        action: "approve",
      })

      expect(approvedTasks.length).toBe(1)
      expect(approval.taskIds).toEqual([task.id])
      const reloadedTask = await prisma.aiOfficeCloneTask.findUniqueOrThrow({
        where: { id: task.id },
      })
      expect(reloadedTask.state).toBe("APPROVED")
      const untouchedTask = await prisma.aiOfficeCloneTask.findUniqueOrThrow({
        where: { id: unselectedTask.id },
      })
      expect(untouchedTask.state).toBe("WAITING_APPROVAL")
    })

    it("submitting a new plan version invalidates previously approved tasks", async () => {
      // Submit plan v2
      await submitPlanService(
        {
          requestId,
          planVersion: 2,
          digest: newDigest,
        },
        testOwnerId
      )

      // Task 1 was APPROVED, should now be invalidated back to WAITING_APPROVAL
      const task1 = await prisma.aiOfficeCloneTask.findFirstOrThrow({
        where: { projectId, key: "TASK-1" },
      })
      expect(task1.state).toBe("WAITING_APPROVAL")
    })

    it("rejects plan versions that do not increase monotonically", async () => {
      await expect(
        submitPlanService(
          { requestId, planVersion: 1, digest: initialDigest },
          testOwnerId
        )
      ).rejects.toThrow(PlanVersionSequenceError)
    })

    it("revoking approval records the selected tasks and prevents a later Start", async () => {
      const activePlan = await prisma.aiOfficeClonePlan.findFirstOrThrow({
        where: { requestId, status: "active" },
      })
      const task = await prisma.aiOfficeCloneTask.create({
        data: {
          projectId,
          planId: activePlan.id,
          key: "TASK-REVOKE",
          title: "Revocation test task",
          state: "WAITING_APPROVAL",
        },
      })

      await approvePlanService({
        scope: "plan",
        targetId: activePlan.id,
        planVersion: activePlan.planVersion,
        digest: activePlan.digest,
        taskIds: [task.id],
        actorId: testOwnerId,
        action: "approve",
      })
      const approved = await prisma.aiOfficeCloneTask.findUniqueOrThrow({
        where: { id: task.id },
      })

      const { approval: revoked } = await approvePlanService({
        scope: "plan",
        targetId: activePlan.id,
        planVersion: activePlan.planVersion,
        digest: activePlan.digest,
        taskIds: [task.id],
        actorId: testOwnerId,
        action: "revoke",
      })
      expect(revoked.taskIds).toEqual([task.id])

      const afterRevoke = await prisma.aiOfficeCloneTask.findUniqueOrThrow({
        where: { id: task.id },
      })
      expect(afterRevoke.state).toBe("WAITING_APPROVAL")

      // Exercise the Start authorization check even if state was left stale by another caller.
      await prisma.aiOfficeCloneTask.update({
        where: { id: task.id },
        data: { state: "APPROVED", version: { increment: 1 } },
      })
      await expect(
        startTaskService({
          taskId: task.id,
          actorId: testOwnerId,
          expectedVersion: afterRevoke.version + 1,
          idempotencyKey: `run-revoked-${runSuffix}`,
        })
      ).rejects.toThrow(TaskMissingApprovalError)
      expect(approved.state).toBe("APPROVED")
    })

    it("commits BLOCKED state and event before returning a dependency error", async () => {
      const activePlan = await prisma.aiOfficeClonePlan.findFirstOrThrow({
        where: { requestId, status: "active" },
      })
      const dependency = await prisma.aiOfficeCloneTask.create({
        data: {
          projectId,
          planId: activePlan.id,
          key: "TASK-DEPENDENCY",
          title: "Unfinished dependency",
          state: "PLANNED",
        },
      })
      const task = await prisma.aiOfficeCloneTask.create({
        data: {
          projectId,
          planId: activePlan.id,
          key: "TASK-BLOCKED",
          title: "Blocked task",
          state: "WAITING_APPROVAL",
        },
      })
      await approvePlanService({
        scope: "plan",
        targetId: activePlan.id,
        planVersion: activePlan.planVersion,
        digest: activePlan.digest,
        taskIds: [task.id],
        actorId: testOwnerId,
        action: "approve",
      })
      await addDependenciesService(task.id, [dependency.id], testOwnerId)
      const approvedTask = await prisma.aiOfficeCloneTask.findUniqueOrThrow({
        where: { id: task.id },
      })

      await expect(
        startTaskService({
          taskId: task.id,
          actorId: testOwnerId,
          expectedVersion: approvedTask.version,
          idempotencyKey: `run-blocked-${runSuffix}`,
        })
      ).rejects.toThrow(TaskDependencyBlockedError)

      const blockedTask = await prisma.aiOfficeCloneTask.findUniqueOrThrow({
        where: { id: task.id },
      })
      expect(blockedTask.state).toBe("BLOCKED")
      const blockedEvents = await prisma.aiOfficeCloneEvent.count({
        where: { taskId: task.id, type: "task.blocked" },
      })
      expect(blockedEvents).toBe(1)
    })

    it("prevents circular dependencies and cross-project dependencies in PostgreSQL", async () => {
      const taskA = await prisma.aiOfficeCloneTask.create({
        data: {
          projectId,
          planId: (
            await prisma.aiOfficeClonePlan.findFirstOrThrow({
              where: { requestId },
            })
          ).id,
          key: "TASK-A",
          title: "Task A",
          state: "PLANNED",
        },
      })

      const taskB = await prisma.aiOfficeCloneTask.create({
        data: {
          projectId,
          planId: taskA.planId,
          key: "TASK-B",
          title: "Task B",
          state: "PLANNED",
        },
      })

      const otherPlan = await prisma.aiOfficeClonePlan.create({
        data: {
          request: {
            create: {
              projectId: otherProjectId,
              title: "Other Request",
              body: "Body",
              createdBy: testOwnerId,
            },
          },
          planVersion: 1,
          digest: initialDigest,
        },
      })

      const taskOther = await prisma.aiOfficeCloneTask.create({
        data: {
          projectId: otherProjectId,
          planId: otherPlan.id,
          key: "TASK-OTHER",
          title: "Task in other project",
          state: "PLANNED",
        },
      })

      // Add valid edge: Task A depends on Task B (A -> B)
      await addDependenciesService(taskA.id, [taskB.id], testOwnerId)

      // Attempt cycle: Task B depends on Task A (B -> A) -> MUST THROW DependencyCycleError
      await expect(
        addDependenciesService(taskB.id, [taskA.id], testOwnerId)
      ).rejects.toThrow(DependencyCycleError)

      // Attempt cross-project dependency -> MUST THROW CrossProjectDependencyError
      await expect(
        addDependenciesService(taskA.id, [taskOther.id], testOwnerId)
      ).rejects.toThrow(CrossProjectDependencyError)
    })

    it("guarantees concurrency safety: starting twice concurrently results in only one run", async () => {
      const activePlan = await prisma.aiOfficeClonePlan.findFirstOrThrow({
        where: { requestId, status: "active" },
      })

      const taskReady = await prisma.aiOfficeCloneTask.create({
        data: {
          projectId,
          planId: activePlan.id,
          key: "TASK-CONCURRENT",
          title: "Task For Concurrency Testing",
          state: "WAITING_APPROVAL",
        },
      })

      // Approve task
      await approvePlanService({
        scope: "plan",
        targetId: activePlan.id,
        planVersion: activePlan.planVersion,
        digest: activePlan.digest,
        taskIds: [taskReady.id],
        actorId: testOwnerId,
        channel: "web",
        action: "approve",
      })

      const taskBeforeStart = await prisma.aiOfficeCloneTask.findUniqueOrThrow({
        where: { id: taskReady.id },
      })
      expect(taskBeforeStart.state).toBe("APPROVED")

      // Attempt concurrent start with same expected version
      const start1 = startTaskService({
        taskId: taskReady.id,
        actorId: testOwnerId,
        expectedVersion: taskBeforeStart.version,
        idempotencyKey: `run-conc-1-${runSuffix}`,
      })

      const start2 = startTaskService({
        taskId: taskReady.id,
        actorId: testOwnerId,
        expectedVersion: taskBeforeStart.version,
        idempotencyKey: `run-conc-2-${runSuffix}`,
      })

      const results = await Promise.allSettled([start1, start2])
      const fulfilled = results.filter((r) => r.status === "fulfilled")
      const rejected = results.filter((r) => r.status === "rejected")

      // Exactly ONE start succeeds!
      expect(fulfilled.length).toBe(1)
      expect(rejected.length).toBe(1)

      // The task runs in database should only have 1 run
      const runs = await prisma.aiOfficeCloneTaskRun.findMany({
        where: { taskId: taskReady.id },
      })
      expect(runs.length).toBe(1)
    })
  }
)
