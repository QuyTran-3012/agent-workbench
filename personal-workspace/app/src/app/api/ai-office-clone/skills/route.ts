import "server-only"

import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import { prisma } from "@/server/db"

export async function GET() {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error
  if (auth.user.role !== "admin") {
    return Response.json({ ok: false, error: "Forbidden", code: "FORBIDDEN" }, { status: 403 })
  }
  try {
    const data = await prisma.aiOfficeCloneSkillRegistry.findMany({
      orderBy: [{ skillId: "asc" }, { cli: "asc" }],
    })
    return Response.json({ ok: true, data })
  } catch {
    return Response.json({ ok: false, error: "Skill registry unavailable", code: "LIST_SKILLS_ERROR" }, { status: 500 })
  }
}
