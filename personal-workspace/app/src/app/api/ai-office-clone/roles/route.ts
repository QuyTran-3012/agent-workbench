import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyProjectOwnership,
} from "@/modules/ai-office-clone/access"
import { DuplicateProfileError } from "@/modules/ai-office-clone/repository"
import {
  AgentProfileCreateSchema,
  ApproverRoleCannotHaveCliError,
  assertNonApproverCli,
} from "@/modules/ai-office-clone/roles"
import {
  createProfileService,
  getEffectiveProfilesService,
  listProfilesService,
} from "@/modules/ai-office-clone/service"

export async function GET(req: NextRequest) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const searchParams = req.nextUrl.searchParams
  const rawProjectId = searchParams.get("projectId")
  const effective = searchParams.get("effective") === "true"

  const projectId = rawProjectId === "null" || !rawProjectId ? null : rawProjectId

  if (projectId) {
    const access = await verifyProjectOwnership(projectId, auth.user)
    if (access.error) return access.error
  }

  try {
    if (effective) {
      const data = await getEffectiveProfilesService(projectId)
      return Response.json({ ok: true, data })
    }

    const profiles = await listProfilesService(projectId)
    return Response.json({ ok: true, data: profiles })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error listing profiles"
    return Response.json(
      { ok: false, error: message, code: "LIST_PROFILES_ERROR" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    )
  }

  const parseResult = AgentProfileCreateSchema.safeParse(body)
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
    assertNonApproverCli(parseResult.data.role, parseResult.data.cli)

    if (parseResult.data.projectId) {
      const access = await verifyProjectOwnership(parseResult.data.projectId, auth.user)
      if (access.error) return access.error
    }

    const profile = await createProfileService(parseResult.data, auth.user.id)
    return Response.json({ ok: true, data: profile }, { status: 201 })
  } catch (err) {
    if (err instanceof DuplicateProfileError) {
      return Response.json(
        { ok: false, error: err.message, code: "DUPLICATE_PROFILE" },
        { status: 409 }
      )
    }

    if (err instanceof ApproverRoleCannotHaveCliError) {
      return Response.json(
        { ok: false, error: err.message, code: "APPROVER_CANNOT_HAVE_CLI" },
        { status: 400 }
      )
    }

    const message = err instanceof Error ? err.message : "Error creating agent profile"
    return Response.json(
      { ok: false, error: message, code: "CREATE_PROFILE_ERROR" },
      { status: 500 }
    )
  }
}
