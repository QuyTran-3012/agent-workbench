import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyTaskAccess,
} from "@/modules/ai-office-clone/access"
import {
  ConcurrencyLimitExceededError,
  startTaskService,
  TaskDependencyBlockedError,
  TaskMissingApprovalError,
} from "@/modules/ai-office-clone/service"
import {
  ConcurrencyVersionError,
  IdempotencyConflictError,
} from "@/modules/ai-office-clone/repository"
import {
  buildAiOfficeCloneJobPayload,
  enqueueAiOfficeCloneJob,
  getAiOfficeCloneBoss,
} from "@/modules/ai-office-clone/queue"

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return access.error

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    )
  }

  const expectedVersion =
    typeof body.expectedVersion === "number" ? body.expectedVersion : undefined
  const idempotencyKey =
    typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined

  if (expectedVersion === undefined || !idempotencyKey) {
    return Response.json(
      {
        ok: false,
        error: "Missing required fields: expectedVersion, idempotencyKey",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    )
  }

  try {
    const outcome = await startTaskService({
      taskId: id,
      expectedVersion,
      actorId: auth.user.id,
      idempotencyKey,
    })

    // Try to enqueue to pg-boss.
    // If enqueue fails (e.g. boss unavailable), durable DB state (QUEUED + pending run)
    // is preserved, and supervisor reaper recovers the job at-least-once.
    let enqueueResult = { enqueued: false }
    try {
      const boss = await getAiOfficeCloneBoss()
      const payload = buildAiOfficeCloneJobPayload({
        projectId: access.project.id,
        taskId: id,
        taskRunId: outcome.run.id,
        attempt: outcome.run.attempt,
        idempotencyKey,
        stage: outcome.task.phase,
      })
      enqueueResult = await enqueueAiOfficeCloneJob(boss, payload)
    } catch (queueErr) {
      console.warn(
        `[ai-office-clone:api] Enqueue to pg-boss failed; supervisor reaper will recover task '${id}':`,
        queueErr
      )
    }

    return Response.json(
      {
        ok: true,
        data: {
          task: outcome.task,
          run: outcome.run,
          enqueued: enqueueResult.enqueued,
        },
      },
      { status: 200 }
    )
  } catch (err) {
    if (
      err instanceof TaskDependencyBlockedError ||
      err instanceof TaskMissingApprovalError ||
      err instanceof ConcurrencyLimitExceededError ||
      err instanceof ConcurrencyVersionError ||
      err instanceof IdempotencyConflictError
    ) {
      return Response.json(
        { ok: false, error: err.message, code: err.name },
        { status: 409 }
      )
    }

    const message = err instanceof Error ? err.message : "Error starting task"
    return Response.json(
      { ok: false, error: message, code: "START_TASK_ERROR" },
      { status: 409 }
    )
  }
}
