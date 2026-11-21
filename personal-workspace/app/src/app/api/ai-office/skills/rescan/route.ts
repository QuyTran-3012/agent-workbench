import "server-only"

import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import { rescanSkillRegistry } from "@/modules/ai-office/skills"
import { prisma } from "@/server/db"

export async function POST() {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error
  if (auth.user.role !== "admin") {
    return Response.json({ ok: false, error: "Forbidden", code: "FORBIDDEN" }, { status: 403 })
  }
  try {
    const data = await rescanSkillRegistry(prisma, { actorId: auth.user.id })
    return Response.json({ ok: true, data })
  } catch {
    return Response.json({ ok: false, error: "Skill rescan failed", code: "SKILL_RESCAN_ERROR" }, { status: 500 })
  }
}
