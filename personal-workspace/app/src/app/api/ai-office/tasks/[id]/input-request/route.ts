import "server-only"

import { NextRequest } from "next/server"
import { z } from "zod"
import { requireAiOfficeApiUser, verifyTaskAccess } from "@/modules/ai-office/access"
import { assertSafeArtifactPath, DEFAULT_ARTIFACTS_ROOT, readArtifact } from "@/modules/ai-office/artifacts"
import {
  getOpenInputRequest,
  InputRequestValidationError,
  NoInputRequestError,
  resolveInputRequest,
} from "@/modules/ai-office/input-request"
import { buildAiOfficeJobPayload, enqueueAiOfficeJob, getAiOfficeBoss } from "@/modules/ai-office/queue"
import { prisma } from "@/server/db"

const ActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("missing_env"),
    values: z.record(z.string().min(1), z.string()),
  }),
  z.object({
    kind: z.literal("approve_db_delete"),
    approve: z.boolean(),
    note: z.string().max(2000).optional(),
  }),
])

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return access.error

  const open = await getOpenInputRequest(prisma, id)
  if (!open) {
    return Response.json(
      { ok: false, error: "Không có yêu cầu nhập liệu nào đang chờ.", code: "NO_INPUT_REQUEST" },
      { status: 409 }
    )
  }

  if (req.nextUrl.searchParams.get("format") === "json") {
    // Key names and labels only: never values.
    const itemLabels = open.kind === "missing_env" ? open.items.map((i) => i.key) : open.items.map((i) => i.label)
    return Response.json({ ok: true, data: { kind: open.kind, itemLabels } })
  }

  let html: string
  try {
    const inputDir = assertSafeArtifactPath(DEFAULT_ARTIFACTS_ROOT, `${id}/input`)
    html = (await readArtifact(inputDir, "input-request.html")).content
  } catch {
    return Response.json(
      { ok: false, error: "Không tìm thấy trang mô tả yêu cầu.", code: "NO_INPUT_REQUEST" },
      { status: 409 }
    )
  }

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      "X-Content-Type-Options": "nosniff",
    },
  })
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return access.error

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    )
  }

  const parsed = ActionSchema.safeParse(body)
  if (!parsed.success) {
    return Response.json(
      {
        ok: false,
        error: "Dữ liệu không hợp lệ.",
        code: "VALIDATION_ERROR",
        issues: parsed.error.issues,
      },
      { status: 400 }
    )
  }

  try {
    const result = await resolveInputRequest(prisma, {
      taskId: id,
      actorId: auth.user.id,
      action: parsed.data,
    })

    if (result.run) {
      try {
        const boss = await getAiOfficeBoss()
        const payload = buildAiOfficeJobPayload({
          projectId: access.project.id,
          taskId: id,
          taskRunId: result.run.id,
          attempt: result.run.attempt,
          idempotencyKey: `input-resolve:${id}:${result.run.id}`,
          stage: "implementation",
        })
        await enqueueAiOfficeJob(boss, payload)
      } catch (queueErr) {
        console.warn(
          `[ai-office:api] Enqueue after input-request failed; supervisor reaper will recover task '${id}':`,
          queueErr
        )
      }
    }

    return Response.json({ ok: true, data: result }, { status: 200 })
  } catch (err) {
    if (err instanceof NoInputRequestError) {
      return Response.json(
        { ok: false, error: err.message, code: err.code },
        { status: 409 }
      )
    }
    if (err instanceof InputRequestValidationError) {
      return Response.json(
        { ok: false, error: err.message, code: err.code },
        { status: 400 }
      )
    }
    throw err
  }
}
