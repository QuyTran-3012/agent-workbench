import fs from "node:fs/promises"

import { getStudioUser } from "@/modules/studio/access"
import { assetPath } from "@/modules/studio/storage"
import { prisma } from "@/server/db"

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const user = await getStudioUser()
  if (!user) {
    return new Response("Not Found", { status: 404 })
  }

  const { id } = await context.params
  if (!id || typeof id !== "string") {
    return new Response("Not Found", { status: 404 })
  }

  const asset = await prisma.studioAsset.findFirst({
    where: { id, userId: user.id },
  })
  if (!asset) {
    return new Response("Not Found", { status: 404 })
  }

  try {
    const filePath = assetPath(user.id, asset.id)
    const fileBuffer = await fs.readFile(filePath)
    return new Response(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": asset.mime,
        "Cache-Control": "private, max-age=3600",
      },
    })
  } catch {
    return new Response("Not Found", { status: 404 })
  }
}
