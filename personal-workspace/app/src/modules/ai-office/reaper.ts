import "server-only"

import type { PgBoss } from "pg-boss"
import type { PrismaClient } from "@/generated/prisma/client"
import { buildAiOfficeJobPayload, enqueueAiOfficeJob } from "./queue"
import { recordEvent } from "./events"
import { recordAuditLog } from "./audit"
import { updateTaskStateWithVersion } from "./repository"
import { killOwnedProcessTree } from "./process"

const KILL_TIMEOUT_MS = 10_000

export interface ReaperOptions {
  unenqueuedGracePeriodMs?: number
  heartbeatTimeoutMs?: number
  limit?: number
}

export interface ReaperResult {
  unenqueuedRecovered: string[]
  orphansReaped: string[]
}

/**
 * Recovers tasks that were committed in DB with state QUEUED and run status 'pending',
 * but whose job was never queued or lost during a web/enqueue crash window.
 */
export async function reapUnenqueuedTasks(
  db: PrismaClient,
  boss: PgBoss | null | undefined,
  options: { gracePeriodMs?: number; limit?: number } = {}
): Promise<string[]> {
  const { gracePeriodMs = 5_000, limit = 50 } = options
  const cutoff = new Date(Date.now() - gracePeriodMs)

  // Find tasks that are in QUEUED state with a pending run created before cutoff
  const queuedTasks = await db.aiOfficeTask.findMany({
    where: {
      state: "QUEUED",
      runs: {
        some: {
          status: "pending",
          createdAt: { lte: cutoff },
        },
      },
    },
    include: {
      runs: {
        where: { status: "pending" },
        orderBy: { attempt: "desc" },
        take: 1,
      },
    },
    take: limit,
  })

  const recoveredIds: string[] = []

  for (const task of queuedTasks) {
    const latestRun = task.runs[0]
    if (!latestRun) continue

    const payload = buildAiOfficeJobPayload({
      projectId: task.projectId,
      taskId: task.id,
      taskRunId: latestRun.id,
      attempt: latestRun.attempt,
      idempotencyKey: latestRun.idempotencyKey,
      stage: task.phase,
    })

    const result = await enqueueAiOfficeJob(boss, payload)
    if (result.enqueued) {
      recoveredIds.push(task.id)
    }
  }

  return recoveredIds
}

/**
 * Reaps agent runs whose heartbeat has expired (crashed worker or orphaned process).
 * Atomically marks the agent run as 'timed_out', the task run as 'failed',
 * and the task as 'FAILED'.
 */
export async function reapOrphanedAgentRuns(
  db: PrismaClient,
  options: { heartbeatTimeoutMs?: number; limit?: number } = {}
): Promise<string[]> {
  const { heartbeatTimeoutMs = 60_000, limit = 50 } = options
  const cutoff = new Date(Date.now() - heartbeatTimeoutMs)

  const staleRuns = await db.aiOfficeAgentRun.findMany({
    where: {
      status: "running",
      OR: [
        { heartbeatAt: { lte: cutoff } },
        { heartbeatAt: null, startedAt: { lte: cutoff } },
      ],
    },
    include: {
      taskRun: {
        include: {
          task: true,
        },
      },
    },
    take: limit,
  })

  const reapedIds: string[] = []

  for (const agentRun of staleRuns) {
    if (!agentRun.taskRun) continue
    const task = agentRun.taskRun.task

    // Kill outside the transaction (a hung kill must not hold it open); the row is still
    // "running" here, so it carries the pid. Leave the run for the next pass if the process survives.
    let killed: string
    try {
      killed = await Promise.race([
        killOwnedProcessTree(db, agentRun.id),
        new Promise<string>((resolve) => setTimeout(() => resolve("kill_failed"), KILL_TIMEOUT_MS).unref()),
      ])
    } catch {
      killed = "kill_failed"
    }
    if (killed === "kill_failed") {
      console.warn(`[ai-office reaper] could not kill process of agent run ${agentRun.id}; retrying next pass`)
      continue
    }

    await db.$transaction(async (tx) => {
      // Re-read agent run inside transaction to verify it is still actively running
      const currentAgentRun = await tx.aiOfficeAgentRun.findUnique({
        where: { id: agentRun.id },
      })
      if (!currentAgentRun || currentAgentRun.status !== "running") {
        return
      }

      // 1. Mark agent run timed_out
      await tx.aiOfficeAgentRun.update({
        where: { id: agentRun.id },
        data: {
          status: "timed_out",
          errorKind: "timeout",
          endedAt: new Date(),
        },
      })

      // The event stream drives the Overview graph: without a closing event the stage would spin as "running" forever.
      await recordEvent(tx, {
        projectId: task.projectId,
        taskId: task.id,
        runId: agentRun.taskRunId,
        type: "run.failed",
        payload: { stage: agentRun.stage, cli: agentRun.cli, role: agentRun.role, agentRunId: agentRun.id, errorKind: "timeout", reason: "Agent heartbeat timed out (reaped by supervisor)" },
      })

      // 2. Only mark task run as failed if it is still in an active/incomplete state
      if (agentRun.taskRunId) {
        const currentTaskRun = await tx.aiOfficeTaskRun.findUnique({
          where: { id: agentRun.taskRunId },
        })
        if (currentTaskRun && ["running", "pending"].includes(currentTaskRun.status)) {
          await tx.aiOfficeTaskRun.update({
            where: { id: agentRun.taskRunId },
            data: {
              status: "failed",
              endedAt: new Date(),
            },
          })
        }
      }

      // 3. Only mark task as FAILED if currently active (do not overwrite COMPLETED or already settled tasks)
      const currentTask = await tx.aiOfficeTask.findUnique({
        where: { id: task.id },
      })
      if (currentTask && ["RUNNING", "VERIFYING"].includes(currentTask.state)) {
        await updateTaskStateWithVersion(tx, {
          taskId: currentTask.id,
          expectedVersion: currentTask.version,
          nextState: "FAILED",
        })

        await recordEvent(tx, {
          projectId: currentTask.projectId,
          taskId: currentTask.id,
          runId: agentRun.taskRunId,
          type: "task.failed",
          payload: {
            reason: "Agent heartbeat timed out (reaped by supervisor)",
            agentRunId: agentRun.id,
          },
        })

        await recordAuditLog(tx, {
          actor: "system:reaper",
          action: "task.reaped_orphan",
          target: currentTask.id,
          after: { agentRunId: agentRun.id },
        })
      }
    })

    reapedIds.push(agentRun.id)
  }

  return reapedIds
}

/**
 * Runs a complete supervisor reaper pass for both crash recovery and orphan reaping.
 */
export async function runReaperPass(
  db: PrismaClient,
  boss: PgBoss | null | undefined,
  options: ReaperOptions = {}
): Promise<ReaperResult> {
  const unenqueuedRecovered = await reapUnenqueuedTasks(db, boss, {
    gracePeriodMs: options.unenqueuedGracePeriodMs,
    limit: options.limit,
  })

  const orphansReaped = await reapOrphanedAgentRuns(db, {
    heartbeatTimeoutMs: options.heartbeatTimeoutMs,
    limit: options.limit,
  })

  return {
    unenqueuedRecovered,
    orphansReaped,
  }
}
