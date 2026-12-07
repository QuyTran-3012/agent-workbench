import "server-only"

import { NextRequest } from "next/server"
import { z } from "zod"
import {
  requireAiOfficeApiUser,
  verifyTaskAccess,
} from "@/modules/ai-office/access"
import {
  CrossProjectDependencyError,
  DependencyCycleError,
} from "@/modules/ai-office/repository"
import {
  addDependenciesService,
  removeDependencyService,
  TaskDependencyLockedError,
  TaskDependencyNotFoundError,
} from "@/modules/ai-office/service"

const AddDependenciesBodySchema = z.object({
  dependsOnTaskIds: z.array(z.string().min(1)).min(1),
})

const RemoveDependencyBodySchema = z.object({
  dependsOnTaskId: z.string().min(1),
})

async function authorizeAdminTask(context: { params: Promise<{ id: string }> }) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return { error: auth.error }

  if (auth.user.role !== "admin") {
    return {
      error: Response.json(
        { ok: false, error: "Forbidden: Admin access required", code: "FORBIDDEN" },
        { status: 403 }
      ),
    }
  }

  const { id } = await context.params
  const access = await verifyTaskAccess(id, auth.user)
  if (access.error) return { error: access.error }

  return { id, user: auth.user }
}

async function parseJsonBody(req: NextRequest) {
  try {
    const body: unknown = await req.json()
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return {
        error: Response.json(
          { ok: false, error: "Invalid JSON body", code: "INVALID_JSON" },
          { status: 400 }
        ),
      }
    }
    return { body }
  } catch {
    return {
      error: Response.json(
        { ok: false, error: "Invalid JSON body", code: "INVALID_JSON" },
        { status: 400 }
      ),
    }
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authz = await authorizeAdminTask(context)
  if (authz.error) return authz.error

  const parsedJson = await parseJsonBody(req)
  if (parsedJson.error) return parsedJson.error

  const parsed = AddDependenciesBodySchema.safeParse(parsedJson.body)
  if (!parsed.success) {
    return Response.json(
      {
        ok: false,
        error: "dependsOnTaskIds must be a non-empty array of task IDs",
        code: "VALIDATION_ERROR",
        issues: parsed.error.issues,
      },
      { status: 400 }
    )
  }

  try {
    const dependencies = await addDependenciesService(
      authz.id,
      parsed.data.dependsOnTaskIds,
      authz.user.id
    )
    return Response.json({ ok: true, data: dependencies }, { status: 200 })
  } catch (err) {
    if (
      err instanceof DependencyCycleError ||
      err instanceof CrossProjectDependencyError
    ) {
      return Response.json(
        { ok: false, error: err.message, code: err.name },
        { status: 409 }
      )
    }

    if (err instanceof Error && err.message.toLowerCase().includes("not found")) {
      return Response.json(
        { ok: false, error: err.message, code: "NOT_FOUND" },
        { status: 404 }
      )
    }

    const message = err instanceof Error ? err.message : "Error adding dependencies"
    return Response.json(
      { ok: false, error: message, code: "ADD_DEPENDENCIES_ERROR" },
      { status: 409 }
    )
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authz = await authorizeAdminTask(context)
  if (authz.error) return authz.error

  const parsedJson = await parseJsonBody(req)
  if (parsedJson.error) return parsedJson.error

  const parsed = RemoveDependencyBodySchema.safeParse(parsedJson.body)
  if (!parsed.success) {
    return Response.json(
      {
        ok: false,
        error: "dependsOnTaskId must be a non-empty string",
        code: "VALIDATION_ERROR",
        issues: parsed.error.issues,
      },
      { status: 400 }
    )
  }

  try {
    const removed = await removeDependencyService(
      authz.id,
      parsed.data.dependsOnTaskId,
      authz.user.id
    )
    return Response.json({ ok: true, data: removed }, { status: 200 })
  } catch (err) {
    if (err instanceof TaskDependencyLockedError) {
      return Response.json(
        { ok: false, error: err.message, code: err.name },
        { status: 409 }
      )
    }

    if (err instanceof TaskDependencyNotFoundError) {
      return Response.json(
        { ok: false, error: err.message, code: err.name },
        { status: 404 }
      )
    }

    const message = err instanceof Error ? err.message : "Error removing dependency"
    return Response.json(
      { ok: false, error: message, code: "REMOVE_DEPENDENCY_ERROR" },
      { status: 409 }
    )
  }
}
