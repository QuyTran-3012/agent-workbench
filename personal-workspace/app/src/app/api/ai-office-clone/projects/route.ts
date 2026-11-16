import "server-only"

import { NextRequest } from "next/server"
import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import {
  ProjectCreateSchemaExtended,
  validateProtectedBranches,
  validateRepoRoot,
} from "@/modules/ai-office-clone/projects"
import {
  createProjectService,
  listProjectsService,
} from "@/modules/ai-office-clone/service"

export async function GET() {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  try {
    const projects = await listProjectsService()
    return Response.json({ ok: true, data: projects })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error listing projects"
    return Response.json(
      { ok: false, error: message, code: "LIST_PROJECTS_ERROR" },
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

  const parseResult = ProjectCreateSchemaExtended.safeParse({
    ...body,
    ownerId: auth.user.id,
  })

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
    validateRepoRoot(parseResult.data.repoRoot)
    const normalizedBranches = validateProtectedBranches(
      parseResult.data.protectedBranches,
      parseResult.data.defaultBranch
    )

    const created = await createProjectService(
      {
        ...parseResult.data,
        protectedBranches: normalizedBranches,
      },
      auth.user.id
    )

    return Response.json({ ok: true, data: created }, { status: 201 })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error creating project"
    const status = message.includes("must be an absolute") || message.includes("Protected branch") ? 400 : 500
    return Response.json(
      { ok: false, error: message, code: status === 400 ? "VALIDATION_ERROR" : "CREATE_PROJECT_ERROR" },
      { status }
    )
  }
}
