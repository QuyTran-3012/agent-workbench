import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyProjectOwnership,
} from "@/modules/ai-office-clone/access"
import { ConcurrencyVersionError } from "@/modules/ai-office-clone/repository"
import {
  AgentProfileUpdateSchema,
  ApproverRoleCannotHaveCliError,
} from "@/modules/ai-office-clone/roles"
import {
  deleteProfileService,
  updateProfileService,
} from "@/modules/ai-office-clone/service"
import { prisma } from "@/server/db"

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id } = await params
  const profile = await prisma.aiOfficeCloneAgentProfile.findUnique({
    where: { id },
  })
  if (!profile) {
    return Response.json(
      { ok: false, error: `Profile '${id}' not found`, code: "NOT_FOUND" },
      { status: 404 }
    )
  }

  if (profile.projectId) {
    const access = await verifyProjectOwnership(profile.projectId, auth.user)
    if (access.error) return access.error
  }

  return Response.json({ ok: true, data: profile })
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id } = await params

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    )
  }

  const parseResult = AgentProfileUpdateSchema.safeParse(body)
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
    const updated = await updateProfileService(id, parseResult.data, auth.user.id)
    return Response.json({ ok: true, data: updated })
  } catch (err) {
    if (err instanceof ConcurrencyVersionError) {
      return Response.json(
        { ok: false, error: err.message, code: "CONCURRENCY_CONFLICT" },
        { status: 409 }
      )
    }

    if (err instanceof ApproverRoleCannotHaveCliError) {
      return Response.json(
        { ok: false, error: err.message, code: "APPROVER_CANNOT_HAVE_CLI" },
        { status: 400 }
      )
    }

    const message = err instanceof Error ? err.message : "Error updating agent profile"
    return Response.json(
      { ok: false, error: message, code: "UPDATE_PROFILE_ERROR" },
      { status: 500 }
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

  try {
    const deleted = await deleteProfileService(id, auth.user.id)
    return Response.json({ ok: true, data: deleted })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error deleting agent profile"
    return Response.json(
      { ok: false, error: message, code: "DELETE_PROFILE_ERROR" },
      { status: 500 }
    )
  }
}
