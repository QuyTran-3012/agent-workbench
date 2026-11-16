import "server-only"

import { NextRequest } from "next/server"
import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import { seedProfilesService } from "@/modules/ai-office-clone/service"

export async function POST(req: NextRequest) {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error

  let force = false
  try {
    const body = await req.json()
    if (body && typeof body.force === "boolean") {
      force = body.force
    }
  } catch {
    // Empty body is okay, defaults to force = false
  }

  try {
    const seeded = await seedProfilesService(auth.user.id, force)
    return Response.json({ ok: true, data: seeded }, { status: 200 })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error seeding profiles"
    return Response.json(
      { ok: false, error: message, code: "SEED_PROFILES_ERROR" },
      { status: 500 }
    )
  }
}
