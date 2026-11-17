import "server-only"

import * as path from "node:path"
import { NextRequest } from "next/server"
import {
  requireAiOfficeCloneApiUser,
  verifyPlanAccess,
} from "@/modules/ai-office-clone/access"
import { prisma } from "@/server/db"
import {
  readArtifact,
  ArtifactPathTraversalError,
  ArtifactSymlinkError,
  ArtifactHashMismatchError,
} from "@/modules/ai-office-clone/artifacts"

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string; artifactId: string }> }
) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  const { id: planId, artifactId } = await context.params
  const access = await verifyPlanAccess(planId, auth.user)
  if (access.error) return access.error

  const artifact = await prisma.aiOfficeCloneArtifact.findUnique({
    where: { id: artifactId },
  })

  if (!artifact || artifact.planId !== planId) {
    return Response.json(
      { ok: false, error: "Artifact not found", code: "NOT_FOUND" },
      { status: 404 }
    )
  }

  try {
    const dir = path.dirname(artifact.path)
    const fileName = path.basename(artifact.path)
    const result = await readArtifact(dir, fileName, artifact.sha256)

    return Response.json({
      ok: true,
      data: {
        id: artifact.id,
        planId: artifact.planId,
        type: artifact.type,
        path: artifact.path,
        sha256: result.sha256,
        sizeBytes: result.sizeBytes,
        content: result.content,
      },
    })
  } catch (err) {
    if (err instanceof ArtifactPathTraversalError) {
      return Response.json(
        { ok: false, error: err.message, code: "PATH_TRAVERSAL_REJECTED" },
        { status: 400 }
      )
    }
    if (err instanceof ArtifactSymlinkError) {
      return Response.json(
        { ok: false, error: err.message, code: "SYMLINK_FORBIDDEN" },
        { status: 403 }
      )
    }
    if (err instanceof ArtifactHashMismatchError) {
      return Response.json(
        { ok: false, error: err.message, code: "HASH_MISMATCH" },
        { status: 409 }
      )
    }

    const message = err instanceof Error ? err.message : "Error reading artifact"
    return Response.json(
      { ok: false, error: message, code: "READ_ARTIFACT_ERROR" },
      { status: 500 }
    )
  }
}
