import "server-only"

import * as path from "node:path"
import { NextRequest } from "next/server"
import {
  requireAiOfficeApiUser,
  verifyPlanAccess,
} from "@/modules/ai-office/access"
import { prisma } from "@/server/db"
import {
  readArtifact,
  DEFAULT_ARTIFACTS_ROOT,
  ArtifactPathTraversalError,
  ArtifactSymlinkError,
  ArtifactHashMismatchError,
} from "@/modules/ai-office/artifacts"

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string; artifactId: string }> }
) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  const { id: planId, artifactId } = await context.params
  const access = await verifyPlanAccess(planId, auth.user)
  if (access.error) return access.error

  const artifact = await prisma.aiOfficeArtifact.findUnique({
    where: { id: artifactId },
  })

  if (!artifact || artifact.planId !== planId) {
    return Response.json(
      { ok: false, error: "Artifact not found", code: "NOT_FOUND" },
      { status: 404 }
    )
  }

  try {
    // Plan artifacts store an absolute path; task artifacts store one relative to the artifacts root.
    const result = path.isAbsolute(artifact.path)
      ? await readArtifact(path.dirname(artifact.path), path.basename(artifact.path), artifact.sha256)
      : await readArtifact(DEFAULT_ARTIFACTS_ROOT, artifact.path, artifact.sha256)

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
