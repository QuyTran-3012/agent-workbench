import "server-only"

import type { PrismaClient } from "@/generated/prisma/client"
import fsp from "node:fs/promises"
import path from "node:path"
import { assertSafeArtifactPath, computeSha256 } from "../artifacts"
import type { StageRunner } from "./types"
import { recordEvent } from "../events"
import { recordAuditLog } from "../audit"
import { updateTaskStateWithVersion } from "../repository"

export interface ExecuteFakeTaskRunParams {
  projectId: string
  taskId: string
  taskRunId: string
  attempt: number
  simulatedDelayMs?: number
  checkAborted?: () => Promise<"CANCEL" | "PAUSE" | null>
}

export interface FakeExecutionResult {
  ok: boolean
  status: string
  agentRunId?: string
  skipped?: boolean
  error?: string
}

/**
 * Fake Adapter: Executes a task stage without spawning any child processes or real CLIs.
 * Manages atomic DB state transitions, heartbeats, fake artifacts, fake handoffs,
 * and handles pause/cancel signals cleanly.
 */
export async function executeFakeTaskRun(
  db: PrismaClient,
  params: ExecuteFakeTaskRunParams
): Promise<FakeExecutionResult> {
  const { projectId, taskId, taskRunId, attempt, simulatedDelayMs = 0, checkAborted } = params

  // 1. Load task and verify state
  const task = await db.aiOfficeCloneTask.findUnique({
    where: { id: taskId },
  })

  if (!task) {
    return { ok: false, status: "NOT_FOUND", error: `Task '${taskId}' not found` }
  }

  // Idempotency: If task is already completed or cancelled, skip execution
  if (["COMPLETED", "CANCELLED", "FAILED"].includes(task.state)) {
    return { ok: true, status: task.state, skipped: true }
  }

  // 2. Transition QUEUED -> RUNNING atomically
  let currentVersion = task.version
  if (task.state === "QUEUED") {
    await db.$transaction(async (tx) => {
      await updateTaskStateWithVersion(tx, {
        taskId: task.id,
        expectedVersion: currentVersion,
        nextState: "RUNNING",
      })

      await tx.aiOfficeCloneTaskRun.update({
        where: { id: taskRunId },
        data: {
          status: "running",
          startedAt: new Date(),
        },
      })

      await recordEvent(tx, {
        projectId,
        taskId: task.id,
        runId: taskRunId,
        type: "run.started",
        payload: { attempt, adapter: "fake" },
      })
    })

    currentVersion += 1
  }

  // 3. Create Agent Run
  const agentRun = await db.aiOfficeCloneAgentRun.create({
    data: {
      taskRunId,
      stage: task.phase ?? "implementation",
      cli: "fake",
      role: task.assignedRole ?? "developer",
      status: "running",
      startedAt: new Date(),
      heartbeatAt: new Date(),
    },
  })

  // Simulated step 1: delay & heartbeat
  if (simulatedDelayMs > 0) {
    await new Promise((r) => setTimeout(r, simulatedDelayMs / 2))
  }

  // Update heartbeat
  await db.aiOfficeCloneAgentRun.update({
    where: { id: agentRun.id },
    data: { heartbeatAt: new Date() },
  })

  // Check cancellation or pause
  const abortAction = checkAborted ? await checkAborted() : null
  const freshTask = await db.aiOfficeCloneTask.findUnique({ where: { id: taskId } })

  if (abortAction === "CANCEL" || freshTask?.state === "CANCEL_REQUESTED") {
    await db.$transaction(async (tx) => {
      await updateTaskStateWithVersion(tx, {
        taskId: task.id,
        expectedVersion: freshTask?.version ?? currentVersion,
        nextState: "CANCELLED",
      })

      await tx.aiOfficeCloneAgentRun.update({
        where: { id: agentRun.id },
        data: {
          status: "cancelled",
          endedAt: new Date(),
        },
      })

      await tx.aiOfficeCloneTaskRun.update({
        where: { id: taskRunId },
        data: {
          status: "cancelled",
          endedAt: new Date(),
        },
      })

      await recordEvent(tx, {
        projectId,
        taskId: task.id,
        runId: taskRunId,
        type: "task.cancelled",
        payload: { reason: "Cancelled by user request" },
      })
    })

    return { ok: true, status: "CANCELLED", agentRunId: agentRun.id }
  }

  if (abortAction === "PAUSE" || freshTask?.state === "PAUSE_REQUESTED") {
    await db.$transaction(async (tx) => {
      await updateTaskStateWithVersion(tx, {
        taskId: task.id,
        expectedVersion: freshTask?.version ?? currentVersion,
        nextState: "PAUSED",
      })

      await tx.aiOfficeCloneAgentRun.update({
        where: { id: agentRun.id },
        data: {
          status: "paused",
          endedAt: new Date(),
        },
      })

      await recordEvent(tx, {
        projectId,
        taskId: task.id,
        runId: taskRunId,
        type: "task.paused",
        payload: { reason: "Paused by user request" },
      })
    })

    return { ok: true, status: "PAUSED", agentRunId: agentRun.id }
  }

  // Simulated step 2: complete artifact & handoff
  if (simulatedDelayMs > 0) {
    await new Promise((r) => setTimeout(r, simulatedDelayMs / 2))
  }

  // 4. Create fake artifact and handoff, and transition to COMPLETED
  await db.$transaction(async (tx) => {
    // Artifact
    await tx.aiOfficeCloneArtifact.create({
      data: {
        taskId: task.id,
        planId: task.planId,
        path: `.ai-office-clone/artifacts/${task.key}/fake-output.md`,
        type: "markdown",
        sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        producedByRunId: agentRun.id,
        version: 1,
      },
    })

    // Handoff
    await tx.aiOfficeCloneHandoff.create({
      data: {
        taskId: task.id,
        fromRunId: taskRunId,
        fromRole: task.assignedRole ?? "developer",
        toRole: "qa-engineer",
        artifacts: [
          {
            path: `.ai-office-clone/artifacts/${task.key}/fake-output.md`,
            type: "markdown",
            sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
          },
        ],
        claimedChecks: {
          exitCode: 0,
          testPassCount: 3,
          testFailCount: 0,
          lintPassed: true,
          typecheckPassed: true,
        },
        status: "accepted",
        validatedAt: new Date(),
      },
    })

    // Agent Run succeeded
    await tx.aiOfficeCloneAgentRun.update({
      where: { id: agentRun.id },
      data: {
        status: "succeeded",
        exitCode: 0,
        endedAt: new Date(),
      },
    })

    // Task Run succeeded
    await tx.aiOfficeCloneTaskRun.update({
      where: { id: taskRunId },
      data: {
        status: "succeeded",
        endedAt: new Date(),
      },
    })

    // Task -> COMPLETED
    const latestTaskState = await tx.aiOfficeCloneTask.findUniqueOrThrow({
      where: { id: task.id },
    })

    await updateTaskStateWithVersion(tx, {
      taskId: task.id,
      expectedVersion: latestTaskState.version,
      nextState: "COMPLETED",
    })

    await recordEvent(tx, {
      projectId,
      taskId: task.id,
      runId: taskRunId,
      type: "task.completed",
      payload: {
        attempt,
        adapter: "fake",
        artifactsCount: 1,
      },
    })

    await recordAuditLog(tx, {
      actor: "system:worker:fake",
      action: "task.completed",
      target: task.id,
      after: { runId: taskRunId, attempt },
    })
  })

  return { ok: true, status: "COMPLETED", agentRunId: agentRun.id }
}

export interface FakeStageStep {
  exitCode: number
  writeFiles: Record<string, string>
  handoff?: object
  delayMs?: number
}

/** Scripted StageRunner keyed by stage; steps are consumed in order (last repeats). No process is spawned. */
export function createFakeStageRunner(script: Record<string, FakeStageStep[]>): StageRunner {
  const used: Record<string, number> = {}
  return async (req) => {
    const steps = script[req.stage]
    if (!steps?.length) throw new Error(`No fake step scripted for stage '${req.stage}'`)
    const step = steps[Math.min(used[req.stage] ?? 0, steps.length - 1)]
    used[req.stage] = (used[req.stage] ?? 0) + 1
    if (step.delayMs) await new Promise((r) => setTimeout(r, step.delayMs))
    await fsp.mkdir(req.outputDir, { recursive: true })
    const files = { ...step.writeFiles }
    if (step.handoff) files["handoff.json"] = JSON.stringify(step.handoff)
    for (const [rel, content] of Object.entries(files)) {
      const target = assertSafeArtifactPath(req.outputDir, rel)
      await fsp.mkdir(path.dirname(target), { recursive: true })
      await fsp.writeFile(target, content)
    }
    return { exitCode: step.exitCode, timedOut: false, stdoutTail: "" }
  }
}

/** Step whose handoff.json declares (with real hashes) every file it writes. */
export function fakeHandoffStep(
  files: Record<string, string>,
  roles: { from: string; to: string } = { from: "fake", to: "fake" }
): FakeStageStep {
  return {
    exitCode: 0,
    writeFiles: files,
    handoff: {
      fromRole: roles.from,
      toRole: roles.to,
      claimedChecks: {},
      artifacts: Object.entries(files).map(([p, c]) => ({ path: p, type: "file", sha256: computeSha256(c) })),
    },
  }
}

/** Happy path for the five execution stages; no process is spawned. */
export const DEFAULT_FAKE_SCRIPT: Record<string, FakeStageStep[]> = {
  implementation: [
    fakeHandoffStep({ "implementation.md": "fake implementation", "changed-files.json": "[]" }, { from: "developer", to: "qa-engineer" }),
  ],
  verification: [fakeHandoffStep({ "test-report.json": '{"passed":3,"failed":0}' }, { from: "qa-engineer", to: "auditor" })],
  security: [fakeHandoffStep({ "security-report.md": "no findings" }, { from: "auditor", to: "git-manager" })],
  git: [fakeHandoffStep({ "commit-message.md": "feat: fake change" }, { from: "git-manager", to: "release-reviewer" })],
  "final-review": [fakeHandoffStep({ "final-review.md": "Verdict: approve" }, { from: "release-reviewer", to: "developer" })],
}
