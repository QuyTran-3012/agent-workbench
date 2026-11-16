import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyProjectOwnership,
} from "@/modules/ai-office-clone/access"
import { createRequestService } from "@/modules/ai-office-clone/service"
import { RequestCreateSchema } from "@/modules/ai-office-clone/validation"
import { prisma } from "@/server/db"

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

  // Validate request body using RequestCreateSchema.
  // Client cannot decide state when creating a request; server always forces initial state DRAFT.
  const parseResult = RequestCreateSchema.safeParse({
    ...body,
    state: "DRAFT",
    createdBy: auth.user.id,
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

  const validatedData = {
    ...parseResult.data,
    state: "DRAFT" as const,
  }

  const access = await verifyProjectOwnership(validatedData.projectId, auth.user)
  if (access.error) return access.error

  try {
    const created = await createRequestService(validatedData, auth.user.id)

    return Response.json({ ok: true, data: created }, { status: 201 })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error creating request"
    return Response.json(
      { ok: false, error: message, code: "CREATE_REQUEST_ERROR" },
      { status: 400 }
    )
  }
}

export async function GET(req: NextRequest) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { searchParams } = new URL(req.url)
  const projectId = searchParams.get("projectId")

  if (!projectId) {
    return Response.json(
      { ok: false, error: "Query param 'projectId' is required", code: "MISSING_PROJECT_ID" },
      { status: 400 }
    )
  }

  const access = await verifyProjectOwnership(projectId, auth.user)
  if (access.error) return access.error

  const requests = await prisma.aiOfficeCloneRequest.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    include: {
      plans: {
        orderBy: { planVersion: "desc" },
        take: 1,
      },
    },
  })

  return Response.json({ ok: true, data: requests })
}
