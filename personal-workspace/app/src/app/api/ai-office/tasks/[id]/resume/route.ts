import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeApiUser,
  verifyTaskAccess,
} from "@/modules/ai-office/access"
import { resumeTaskService } from "@/modules/ai-office/service"
import { ConcurrencyVersionError } from "@/modules/ai-office/repository"
import {
  buildAiOfficeJobPayload,
  enqueueAiOfficeJob,
  getAiOfficeBoss,
} from "@/modules/ai-office/queue"
import { prisma } from "@/server/db"

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return access.error

  let body: Record<string, unknown> = {}
  try {
    body = await req.json()
  } catch {
    // optional body
  }

  const expectedVersion =
    typeof body.expectedVersion === "number" ? body.expectedVersion : access.task.version

  try {
    const updated = await resumeTaskService(
      id,
      expectedVersion,
      auth.user.id
    )

    // Re-enqueue the latest run if pending or interrupted
    const latestRun = await prisma.aiOfficeTaskRun.findFirst({
      where: { taskId: id },
      orderBy: { attempt: "desc" },
    })

    if (latestRun) {
      try {
        const boss = await getAiOfficeBoss()
        const payload = buildAiOfficeJobPayload({
          projectId: access.project.id,
          taskId: id,
          taskRunId: latestRun.id,
          attempt: latestRun.attempt,
          idempotencyKey: latestRun.idempotencyKey,
          stage: updated.phase,
        })
        await enqueueAiOfficeJob(boss, payload)
      } catch (queueErr) {
        console.warn(
          `[ai-office:api] Enqueue on resume failed; supervisor reaper will recover task '${id}':`,
          queueErr
        )
      }
    }

    return Response.json({ ok: true, data: updated }, { status: 200 })
  } catch (err) {
    if (err instanceof ConcurrencyVersionError) {
      return Response.json(
        { ok: false, error: err.message, code: err.name },
        { status: 409 }
      )
    }

    const message = err instanceof Error ? err.message : "Error resuming task"
    return Response.json(
      { ok: false, error: message, code: "RESUME_TASK_ERROR" },
      { status: 409 }
    )
  }
}
