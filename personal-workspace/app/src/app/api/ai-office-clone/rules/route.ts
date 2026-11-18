import "server-only"

import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import path from "node:path"
import { listRuleFiles } from "@/modules/ai-office-clone/policy"
import { resolveConfigPath } from "@/modules/ai-office-clone/skills"

export async function GET() {
  const auth = await requireAiOfficeCloneApiUser()
  if (auth.error) return auth.error
  if (auth.user.role !== "admin") {
    return Response.json({ ok: false, error: "Forbidden", code: "FORBIDDEN" }, { status: 403 })
  }
  try {
    return Response.json({ ok: true, data: await listRuleFiles(path.dirname(resolveConfigPath("rules/global.md"))) })
  } catch {
    return Response.json({ ok: false, error: "Rules unreadable", code: "RULES_ERROR" }, { status: 500 })
  }
}
