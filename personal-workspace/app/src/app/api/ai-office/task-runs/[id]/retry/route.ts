import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeApiUser,
  verifyTaskRunAccess,
} from "@/modules/ai-office/access"
import { retryTaskService } from "@/modules/ai-office/service"
import {
  ConcurrencyVersionError,
  IdempotencyConflictError,
} from "@/modules/ai-office/repository"
import { FixCyclesExhaustedError } from "@/modules/ai-office/verification"
import {
  buildAiOfficeJobPayload,
  enqueueAiOfficeJob,
  getAiOfficeBoss,
} from "@/modules/ai-office/queue"

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyTaskRunAccess(id, auth.user)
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
    typeof body.expectedVersion === "number" ? body.expectedVersion : access.task.version
  const idempotencyKey =
    typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined

  if (!idempotencyKey) {
    return Response.json(
      {
        ok: false,
        error: "Missing required field: idempotencyKey",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    )
  }

  try {
    const outcome = await retryTaskService(
      access.task.id,
      expectedVersion,
      auth.user.id,
      idempotencyKey
    )

    // Enqueue the new attempt run to pg-boss
    let enqueueResult = { enqueued: false }
    try {
      const boss = await getAiOfficeBoss()
      const payload = buildAiOfficeJobPayload({
        projectId: access.project.id,
        taskId: access.task.id,
        taskRunId: outcome.run.id,
        attempt: outcome.run.attempt,
        idempotencyKey,
        stage: outcome.task.phase,
      })
      enqueueResult = await enqueueAiOfficeJob(boss, payload)
    } catch (queueErr) {
      console.warn(
        `[ai-office:api] Enqueue on retry failed; supervisor reaper will recover task '${access.task.id}':`,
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
    if (err instanceof FixCyclesExhaustedError) {
      return Response.json(
        { ok: false, error: err.message, code: "FIX_CYCLES_EXHAUSTED" },
        { status: 409 }
      )
    }
    if (
      err instanceof ConcurrencyVersionError ||
      err instanceof IdempotencyConflictError
    ) {
      return Response.json(
        { ok: false, error: err.message, code: err.name },
        { status: 409 }
      )
    }

    const message = err instanceof Error ? err.message : "Error retrying task"
    return Response.json(
      { ok: false, error: message, code: "RETRY_TASK_ERROR" },
      { status: 409 }
    )
  }
}
