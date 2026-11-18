import "server-only"

import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyPlanAccess,
} from "@/modules/ai-office-clone/access"
import {
  approveDesignService,
  DesignArtifactsMissingError,
  DesignDigestMismatchError,
} from "@/modules/ai-office-clone/service"
import { SHA256_REGEX } from "@/modules/ai-office-clone/validation"

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id } = await context.params
  const access = await verifyPlanAccess(id, auth.user)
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

  const digest = typeof body.digest === "string" ? body.digest.trim() : undefined
  const action = body.action === "revoke" ? "revoke" : "approve"

  if (!digest || !SHA256_REGEX.test(digest)) {
    return Response.json(
      {
        ok: false,
        error: "Missing or invalid required field: digest (must be a 64-character SHA-256 hex string)",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    )
  }

  try {
    const result = await approveDesignService({
      planId: id,
      digest,
      actorId: auth.user.id,
      channel: "web",
      action,
    })

    return Response.json({ ok: true, data: result }, { status: 200 })
  } catch (err) {
    if (err instanceof DesignDigestMismatchError || err instanceof DesignArtifactsMissingError) {
      return Response.json(
        { ok: false, error: err.message, code: err.name },
        { status: 409 }
      )
    }

    if (err && typeof err === "object" && "code" in err && (err as { code: string }).code === "P2025") {
      return Response.json(
        { ok: false, error: err instanceof Error ? err.message : "Not found", code: "NOT_FOUND" },
        { status: 404 }
      )
    }

    const message = err instanceof Error ? err.message : "Error approving design"
    return Response.json(
      { ok: false, error: message, code: "INTERNAL_ERROR" },
      { status: 500 }
    )
  }
}
