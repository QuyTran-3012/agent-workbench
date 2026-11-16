import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyProjectOwnership,
} from "@/modules/ai-office-clone/access"
import { ProjectUpdateSchema } from "@/modules/ai-office-clone/projects"
import { ConcurrencyVersionError } from "@/modules/ai-office-clone/repository"
import {
  deleteProjectService,
  getProjectService,
  updateProjectService,
} from "@/modules/ai-office-clone/service"

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id } = await params
  const access = await verifyProjectOwnership(id, auth.user)
  if (access.error) return access.error

  const project = await getProjectService(id)
  if (!project) {
    return Response.json(
      { ok: false, error: `Project '${id}' not found`, code: "NOT_FOUND" },
      { status: 404 }
    )
  }

  return Response.json({ ok: true, data: project })
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id } = await params
  const access = await verifyProjectOwnership(id, auth.user)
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

  const parseResult = ProjectUpdateSchema.safeParse(body)
  if (!parseResult.success) {
    return Response.json(
      {
        ok: false,
        error: "Validation error",
        details: parseResult.error.flatten(),
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    )
  }

  try {
    const updated = await updateProjectService(id, parseResult.data, auth.user.id)
    return Response.json({ ok: true, data: updated })
  } catch (err) {
    if (err instanceof ConcurrencyVersionError) {
      return Response.json(
        {
          ok: false,
          error: err.message,
          code: "CONCURRENCY_CONFLICT",
        },
        { status: 409 }
      )
    }

    const message = err instanceof Error ? err.message : "Error updating project"
    const status = message.includes("must be an absolute") || message.includes("Protected branch") ? 400 : 500
    return Response.json(
      { ok: false, error: message, code: status === 400 ? "VALIDATION_ERROR" : "UPDATE_PROJECT_ERROR" },
      { status }
    )
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id } = await params
  const access = await verifyProjectOwnership(id, auth.user)
  if (access.error) return access.error

  try {
    const deleted = await deleteProjectService(id, auth.user.id)
    return Response.json({ ok: true, data: deleted })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error deleting project"
    return Response.json(
      { ok: false, error: message, code: "DELETE_PROJECT_ERROR" },
      { status: 500 }
    )
  }
}
