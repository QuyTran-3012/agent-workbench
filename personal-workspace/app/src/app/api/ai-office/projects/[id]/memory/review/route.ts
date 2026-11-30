import "server-only"

import { NextRequest } from "next/server"
import { requireAiOfficeApiUser, verifyProjectOwnership } from "@/modules/ai-office/access"
import { isSafeSlug, reviewCandidate, withdrawPatch } from "@/modules/ai-office/project-memory-review"
import { createReviewDeps } from "@/modules/ai-office/project-memory-review-deps"

const DIGEST = /^[0-9a-f]{64}$/

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id } = await params
  const access = await verifyProjectOwnership(id, auth.user)
  if (access.error) return access.error

  let body: Record<string, unknown>
  try {
    const parsed = await req.json()
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("body")
    body = parsed as Record<string, unknown>
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    )
  }

  const { candidateId, decision, expectedIndexDigest, note } = body
  if (decision === "withdraw") {
    if (!isSafeSlug(candidateId)) {
      return Response.json(
        { ok: false, error: "Invalid request body", code: "VALIDATION_ERROR" },
        { status: 400 }
      )
    }
    try {
      const result = await withdrawPatch(
        { projectId: access.project.id, candidateId, actorId: auth.user.id },
        createReviewDeps()
      )
      if (result.outcome === "not_found") {
        return Response.json({ ok: false, error: "Candidate not found", code: "NOT_FOUND" }, { status: 404 })
      }
      const status = result.outcome === "conflict" ? 409 : 200
      return Response.json({ ok: status === 200, ...result }, { status })
    } catch {
      return Response.json(
        { ok: false, error: "Internal error", code: "INTERNAL_ERROR" },
        { status: 500 }
      )
    }
  }
  if (
    !isSafeSlug(candidateId) ||
    (decision !== "accept" && decision !== "reject") ||
    typeof expectedIndexDigest !== "string" ||
    !DIGEST.test(expectedIndexDigest) ||
    (note !== undefined && typeof note !== "string")
  ) {
    return Response.json(
      { ok: false, error: "Invalid request body", code: "VALIDATION_ERROR" },
      { status: 400 }
    )
  }

  try {
    // Project id comes from the path; actor comes from the session. Body fields for either are ignored.
    const result = await reviewCandidate(
      {
        projectId: access.project.id,
        candidateId,
        decision,
        expectedIndexDigest,
        actorId: auth.user.id,
        note,
      },
      createReviewDeps()
    )
    if (result.outcome === "not_found") {
      return Response.json({ ok: false, error: "Candidate not found", code: "NOT_FOUND" }, { status: 404 })
    }
    const status = result.outcome === "conflict" ? 409 : result.outcome === "quarantined" ? 422 : 200
    return Response.json({ ok: status === 200, ...result }, { status })
  } catch {
    return Response.json(
      { ok: false, error: "Internal error", code: "INTERNAL_ERROR" },
      { status: 500 }
    )
  }
}
