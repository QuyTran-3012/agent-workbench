import { describe, expect, it, beforeAll, afterAll } from "vitest"
import * as fs from "node:fs"
import * as path from "node:path"
import * as os from "node:os"
import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { prisma } from "@/server/db"
import { canTransitionTask } from "@/modules/ai-office/state-machine"
import { formatAuditLogRecord } from "@/modules/ai-office/audit"
import {
  createProjectService,
  createRequestService,
  submitPlanService,
  approvePlanService,
  startTaskService,
  cancelTaskService,
  retryTaskService,
} from "@/modules/ai-office/service"
import {
  createFakeStageRunner,
  fakeHandoffStep,
  type FakeStageStep,
} from "@/modules/ai-office/adapters/fake"
import { runTaskPipeline } from "@/modules/ai-office/pipeline"
import { approvePushService, pushTaskBranch } from "@/modules/ai-office/git-policy"
import {
  createReleaseService,
  approveReleaseService,
  runDeployment,
  releaseDigest,
} from "@/modules/ai-office/deploy"
import { getEventsAfter } from "@/modules/ai-office/events"
import { createAiOfficeSSEStream } from "@/modules/ai-office/sse-stream"
import { runHostCommand, type DeployCommandRunner } from "@/modules/ai-office/process"

const hasTestDb = Boolean(process.env.DATABASE_URL_TEST)

// Argument arrays, not a shell string: cmd.exe on Windows does not understand single quotes.
const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, stdio: "ignore" })

// The pipeline preflight provisions a Postgres container per project; this test has no Docker.
const noDbIsolation = {
  provisionProjectDb: async () => ({
    key: "e2e",
    port: 5434,
    composeFile: "/nonexistent/docker-compose.db.yml",
    urls: { dev: "postgresql://x", test: "postgresql://x", shadow: "postgresql://x" },
  }),
  syncDevDb: async () => ({ kind: "up-to-date" as const }),
  writeEnvFiles: async () => ({ missing: [] }),
}

describe("ai-office e2e invariants (unit)", () => {
  it("enforces stage progression and valid task state transitions", () => {
    // Under the state machine, VERIFYING can transition to REVIEWING only when verification succeeds
    expect(canTransitionTask("VERIFYING", "REVIEWING")).toBe(true)
    expect(canTransitionTask("FAILED", "REVIEWING")).toBe(false)
    expect(canTransitionTask("PAUSED", "REVIEWING")).toBe(false)
    expect(canTransitionTask("DRAFT", "REVIEWING")).toBe(false)
    expect(canTransitionTask("COMPLETED", "RUNNING")).toBe(false)
  })

  it("verifies audit record formatting for every required action", () => {
    const requiredActions = [
      "plan.approve",
      "task.start",
      "push.approve",
      "task.push",
      "release.approve.staging",
      "release.deploy.staging",
    ]

    for (const action of requiredActions) {
      const entry = formatAuditLogRecord({
        id: `log-${action}`,
        actor: "admin-1",
        action,
        target: "task-1",
        before: null,
        after: { ok: true },
        createdAt: new Date(),
      })
      expect(entry.action).toBe(action)
      expect(entry.id).toBeDefined()
    }
  })
})

describe.skipIf(!hasTestDb)("ai-office full e2e lifecycle (personal_workspace_test)", () => {
  const runSuffix = randomUUID().slice(0, 8)
  const testUserId = `qa-e2e-user-${runSuffix}`
  const initialDigest = "4444444444444444444444444444444444444444444444444444444444444444"

  let tmpBaseDir: string
  let tmpRepoDir: string
  let tmpRemoteDir: string
  let tmpArtifactsDir: string
  let tmpWorktreesDir: string

  let projectId: string
  let requestId: string
  let planId: string
  let taskId: string
  let completedSha = ""

  beforeAll(async () => {
    // 1. Create temporary directory structure for git repo, bare remote, artifacts, and worktrees
    tmpBaseDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "aoc-e2e-"))
    tmpRepoDir = path.join(tmpBaseDir, "repo")
    tmpRemoteDir = path.join(tmpBaseDir, "remote.git")
    tmpArtifactsDir = path.join(tmpBaseDir, "artifacts")
    tmpWorktreesDir = path.join(tmpBaseDir, "worktrees")

    await fs.promises.mkdir(tmpRepoDir, { recursive: true })
    await fs.promises.mkdir(tmpArtifactsDir, { recursive: true })
    await fs.promises.mkdir(tmpWorktreesDir, { recursive: true })

    // Initialize git repository with main branch and an initial commit
    git(tmpRepoDir, "init", "-b", "main")
    git(tmpRepoDir, "config", "user.name", "E2E Tester")
    git(tmpRepoDir, "config", "user.email", "e2e@example.test")
    await fs.promises.writeFile(path.join(tmpRepoDir, "README.md"), "# E2E Test Repo\n", "utf8")
    git(tmpRepoDir, "add", "README.md")
    git(tmpRepoDir, "commit", "-m", "initial commit")

    // Create bare clone to act as git remote origin
    git(tmpBaseDir, "clone", "--bare", tmpRepoDir, tmpRemoteDir)
    git(tmpRepoDir, "remote", "add", "origin", tmpRemoteDir)

    // 2. Seed test user
    await prisma.user.create({
      data: {
        id: testUserId,
        name: "QA E2E Admin",
        email: `qa-e2e-${runSuffix}@example.test`,
        role: "admin",
      },
    })

    // 3. Create project via service
    const project = await createProjectService(
      {
        key: `e2e-${runSuffix}`,
        name: "E2E Lifecycle Project",
        repoRoot: tmpRepoDir,
        ownerId: testUserId,
      },
      testUserId
    )
    projectId = project.id

    // Configure deploy command for project
    await prisma.aiOfficeProject.update({
      where: { id: projectId },
      data: {
        deployConfig: {
          // Deploy binaries must be allowlisted absolute paths; the runner below is fake, so node is never spawned.
          staging: { argv: [process.execPath, "-e", ""], cwd: tmpRepoDir },
        },
      },
    })
  })

  afterAll(async () => {
    // Teardown database records in reverse dependency order
    try {
      await prisma.aiOfficeDeployment.deleteMany({ where: { release: { task: { projectId } } } })
      await prisma.aiOfficeRelease.deleteMany({ where: { task: { projectId } } })
      await prisma.aiOfficeArtifact.deleteMany({ where: { task: { projectId } } })
      await prisma.aiOfficeEvent.deleteMany({ where: { projectId } })
      await prisma.aiOfficeApproval.deleteMany({ where: { actorId: testUserId } })
      await prisma.aiOfficeAgentRun.deleteMany({ where: { taskRun: { task: { projectId } } } })
      await prisma.aiOfficeTaskRun.deleteMany({ where: { task: { projectId } } })
      await prisma.aiOfficeTask.deleteMany({ where: { projectId } })
      await prisma.aiOfficePlan.deleteMany({ where: { request: { projectId } } })
      await prisma.aiOfficeRequest.deleteMany({ where: { projectId } })
      await prisma.aiOfficeAuditLog.deleteMany({ where: { actor: testUserId } })
      await prisma.aiOfficeProject.deleteMany({ where: { id: projectId } })
      await prisma.user.deleteMany({ where: { id: testUserId } })
    } catch {
      // ignore errors during teardown
    }

    if (tmpBaseDir) {
      await fs.promises.rm(tmpBaseDir, { recursive: true, force: true }).catch(() => {})
    }
  })

  it("executes full intake -> planning -> approve -> start -> fail/fix -> security -> git -> review -> COMPLETED -> release staging -> approve -> deploy", async () => {
    // 1. Intake: create request
    const request = await createRequestService(
      {
        projectId,
        title: "E2E Feature Request",
        body: "Full pipeline execution with verification failure recovery",
        workflowId: "backend-feature",
        createdBy: testUserId,
      },
      testUserId
    )
    requestId = request.id

    // 2. Planning: submit plan
    const plan = await submitPlanService(
      {
        requestId,
        planVersion: 1,
        digest: initialDigest,
      },
      testUserId
    )
    planId = plan.id

    // Create task under plan
    const task = await prisma.aiOfficeTask.create({
      data: {
        projectId,
        planId,
        key: `TASK-${runSuffix}-1`,
        title: "Implement feature with verification",
        phase: "planning",
        state: "WAITING_APPROVAL",
      },
    })
    taskId = task.id

    // 3. Approve plan and task
    const { approvedTasks } = await approvePlanService(
      {
        scope: "plan",
        targetId: planId,
        planVersion: 1,
        digest: initialDigest,
        taskIds: [taskId],
        actorId: testUserId,
        channel: "web",
        action: "approve",
      },
      prisma
    )
    expect(approvedTasks).toHaveLength(1)
    expect(approvedTasks[0].state).toBe("APPROVED")

    // 4. Start task
    const started = await startTaskService(
      {
        taskId,
        expectedVersion: approvedTasks[0].version,
        actorId: testUserId,
        idempotencyKey: `idem-${taskId}-1`,
      },
      prisma
    )
    expect(started.task.state).toBe("QUEUED")
    expect(started.run.id).toBeDefined()

    // 5. Script fake stage runner:
    // verification fails on attempt 1, loops back to implementation, then passes on attempt 2
    const fakeScript: Record<string, FakeStageStep[]> = {
      implementation: [
        fakeHandoffStep(
          { "implementation.md": "feat: initial implementation code", "changed-files.json": "[]" },
          { from: "developer", to: "qa-engineer" }
        ),
        fakeHandoffStep(
          { "implementation.md": "feat: fixed implementation code", "changed-files.json": "[]" },
          { from: "developer", to: "qa-engineer" }
        ),
      ],
      verification: [
        // Attempt 1: the QA run itself succeeds but reports a failing test, so the pipeline loops back
        fakeHandoffStep({ "test-report.json": JSON.stringify({ passed: 0, failed: 1 }) }),
        // Attempt 2: verification passes
        fakeHandoffStep(
          { "test-report.json": JSON.stringify({ passed: 1, failed: 0 }) },
          { from: "qa-engineer", to: "auditor" }
        ),
      ],
      security: [
        fakeHandoffStep(
          { "security-report.md": "Auditor report: no CVEs found" },
          { from: "auditor", to: "git-manager" }
        ),
      ],
      git: [
        fakeHandoffStep(
          { "commit-message.md": "feat: completed e2e backend feature" },
          { from: "git-manager", to: "release-reviewer" }
        ),
      ],
      "final-review": [
        fakeHandoffStep(
          { "final-review.md": "Verdict: approve" },
          { from: "release-reviewer", to: "developer" }
        ),
      ],
    }

    const scripted = createFakeStageRunner(fakeScript)
    // A real developer run edits the worktree; the pipeline stops a fix run that changed nothing.
    let implRuns = 0
    const runner: typeof scripted = async (req) => {
      if (req.stage === "implementation") {
        implRuns += 1
        fs.writeFileSync(path.join(req.cwd, `e2e-change-${implRuns}.txt`), `change ${implRuns}`)
      }
      return scripted(req)
    }

    // 6. Run pipeline
    const pipelineOutcome = await runTaskPipeline(
      prisma,
      {
        taskRunId: started.run.id,
        runner,
        artifactsRoot: tmpArtifactsDir,
        worktreesRoot: tmpWorktreesDir,
        signal: new AbortController().signal,
      },
      {
        run: runHostCommand,
        ...noDbIsolation,
      }
    )

    expect(pipelineOutcome.finalState).toBe("COMPLETED")

    const taskReloaded = await prisma.aiOfficeTask.findUniqueOrThrow({ where: { id: taskId } })
    expect(taskReloaded.state).toBe("COMPLETED")
    expect(taskReloaded.worktreePath).toBeDefined()

    // Retrieve the commit sha produced by git stage
    const revParseResult = await runHostCommand("git", ["rev-parse", "HEAD"], {
      cwd: taskReloaded.worktreePath!,
    })
    completedSha = revParseResult.stdout.trim()
    expect(completedSha).toMatch(/^[a-f0-9]{40}$/i)

    // 7. Approve push
    const pushApproval = await approvePushService(
      {
        taskId,
        sha: completedSha,
        actorId: testUserId,
        channel: "web",
      },
      prisma
    )
    expect(pushApproval.digest).toBe(completedSha.toLowerCase())

    // 8. Push task branch to remote
    const pushResult = await pushTaskBranch({
      db: prisma,
      taskId,
      remote: "origin",
      run: runHostCommand,
    })
    expect(pushResult.sha).toBe(completedSha.toLowerCase())

    // 9. Release staging: create and approve
    const release = await createReleaseService(
      {
        taskId,
        target: "staging",
        actorId: testUserId,
        idempotencyKey: `rel-idem-${taskId}-staging`,
      },
      prisma
    )
    expect(release.state).toBe("WAITING_DEPLOY_APPROVAL")

    const relDigest = releaseDigest(release.sha, release.target, release.configDigest)
    const approvalRecord = await approveReleaseService(
      {
        releaseId: release.id,
        digest: relDigest,
        actorId: testUserId,
        channel: "web",
      },
      prisma
    )
    expect(approvalRecord.digest).toBe(relDigest)

    // 10. Deploy (fake)
    const deployRunner: DeployCommandRunner = async () => ({
      exitCode: 0,
      stdout: "Deploy to staging completed successfully",
      stderr: "",
      durationMs: 10,
      timedOut: false,
    })

    const deployOutcome = await runDeployment(prisma, release.id, deployRunner, {
      allowlist: [process.execPath],
      headOf: async () => completedSha,
      artifactsRoot: tmpArtifactsDir,
    })

    expect(deployOutcome).toBe("deployed")

    const deployedRelease = await prisma.aiOfficeRelease.findUniqueOrThrow({
      where: { id: release.id },
    })
    expect(deployedRelease.state).toBe("DEPLOYED")
  })

  it("e2e: a failing test can never reach REVIEWING", async () => {
    // Create an independent task under the same plan
    const failingTask = await prisma.aiOfficeTask.create({
      data: {
        projectId,
        planId,
        key: `TASK-${runSuffix}-FAILING`,
        title: "Task with permanent verification failure",
        phase: "planning",
        state: "WAITING_APPROVAL",
      },
    })

    const { approvedTasks } = await approvePlanService(
      {
        scope: "plan",
        targetId: planId,
        planVersion: 1,
        digest: initialDigest,
        taskIds: [failingTask.id],
        actorId: testUserId,
        channel: "web",
        action: "approve",
      },
      prisma
    )

    const startedFailing = await startTaskService(
      {
        taskId: failingTask.id,
        expectedVersion: approvedTasks[0].version,
        actorId: testUserId,
        idempotencyKey: `idem-${failingTask.id}-1`,
      },
      prisma
    )

    // Script where verification ALWAYS fails
    const alwaysFailScript: Record<string, FakeStageStep[]> = {
      implementation: [
        fakeHandoffStep(
          { "implementation.md": "buggy code", "changed-files.json": "[]" },
          { from: "developer", to: "qa-engineer" }
        ),
      ],
      verification: [
        {
          exitCode: 1,
          writeFiles: { "test-report.json": JSON.stringify({ passed: 0, failed: 5 }) },
        },
      ],
      security: [fakeHandoffStep({ "security.md": "clean" })],
      git: [fakeHandoffStep({ "commit-message.md": "feat: should not reach here" })],
      "final-review": [fakeHandoffStep({ "final-review.md": "Verdict: approve" })],
    }

    const failingOutcome = await runTaskPipeline(
      prisma,
      {
        taskRunId: startedFailing.run.id,
        runner: createFakeStageRunner(alwaysFailScript),
        artifactsRoot: tmpArtifactsDir,
        worktreesRoot: tmpWorktreesDir,
        signal: new AbortController().signal,
      },
      {
        run: runHostCommand,
        ...noDbIsolation,
      }
    )

    // Task must fail after fix cycles without ever reaching REVIEWING
    expect(failingOutcome.finalState).toBe("FAILED")

    const finalTaskState = await prisma.aiOfficeTask.findUniqueOrThrow({
      where: { id: failingTask.id },
    })
    expect(finalTaskState.state).toBe("FAILED")

    // Assert that across all recorded lifecycle events for this task, REVIEWING was NEVER visited
    const recordedEvents = await prisma.aiOfficeEvent.findMany({
      where: { taskId: failingTask.id },
    })

    for (const ev of recordedEvents) {
      const payload = ev.payload as Record<string, unknown>
      expect(payload.to).not.toBe("REVIEWING")
      expect(payload.nextState).not.toBe("REVIEWING")
    }
  })

  it("e2e: audit has entries for every approve, start, push and deploy", async () => {
    // Query all audit logs produced for this test user/project
    const auditEntries = await prisma.aiOfficeAuditLog.findMany({
      where: {
        actor: { in: [testUserId, "system"] },
      },
      select: { action: true },
    })

    const actions = auditEntries.map((e) => e.action)

    // Assert that every mandated action is present
    expect(actions).toContain("plan.approve")
    expect(actions).toContain("task.start")
    expect(actions).toContain("push.approve")
    expect(actions).toContain("task.push")
    expect(actions).toContain("release.approve.release")
    expect(actions).toContain("release.deploy")
  })

  it("handles cancel, retry after FAILED, and SSE replay with Last-Event-ID", async () => {
    // 1. Branch: Cancel task
    const cancelTask = await prisma.aiOfficeTask.create({
      data: {
        projectId,
        planId,
        key: `TASK-${runSuffix}-CANCEL`,
        title: "Task to be cancelled",
        phase: "planning",
        state: "WAITING_APPROVAL",
      },
    })

    const cancelled = await cancelTaskService(
      cancelTask.id,
      cancelTask.version,
      testUserId,
      "User cancelled task"
    )
    expect(cancelled.state).toBe("CANCELLED")

    // 2. Branch: Retry task after FAILED
    const failedTask = await prisma.aiOfficeTask.create({
      data: {
        projectId,
        planId,
        key: `TASK-${runSuffix}-RETRY`,
        title: "Task to be retried",
        phase: "implementation",
        state: "FAILED",
        version: 1,
      },
    })
    // Create an initial taskRun for it
    await prisma.aiOfficeTaskRun.create({
      data: {
        taskId: failedTask.id,
        attempt: 1,
        idempotencyKey: `idem-${failedTask.id}-1`,
        status: "failed",
      },
    })

    // Retrying a task needs a plan approval that covers that task.
    await prisma.aiOfficeApproval.create({
      data: {
        scope: "plan",
        targetId: planId,
        planVersion: 1,
        digest: initialDigest,
        taskIds: [failedTask.id],
        actorId: testUserId,
        channel: "web",
        action: "approve",
      },
    })

    const retried = await retryTaskService(
      failedTask.id,
      failedTask.version,
      testUserId,
      `retry-${failedTask.id}-2`
    )
    expect(retried.task.state).toBe("QUEUED")
    expect(retried.run.attempt).toBe(2)

    // 3. SSE Replay with Last-Event-ID
    const allEvents = await prisma.aiOfficeEvent.findMany({
      where: { projectId },
      orderBy: { id: "asc" },
    })

    expect(allEvents.length).toBeGreaterThanOrEqual(3)
    const pivotEvent = allEvents[0]

    // Replay via getEventsAfter
    const replayed = await getEventsAfter(projectId, pivotEvent.id)

    expect(replayed.length).toBe(allEvents.length - 1)
    for (const r of replayed) {
      expect(BigInt(r.id)).toBeGreaterThan(pivotEvent.id)
    }

    // Verify SSE Stream creation with Last-Event-ID
    const dummyReq = new Request("http://localhost:3000/api/ai-office/events")
    const sseResponse = createAiOfficeSSEStream({
      req: dummyReq,
      projectId,
      lastEventId: String(pivotEvent.id),
    })

    expect(sseResponse.status).toBe(200)
    expect(sseResponse.headers.get("Content-Type")).toMatch(/^text\/event-stream/)
  })
})
