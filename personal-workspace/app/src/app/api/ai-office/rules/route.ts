import "server-only"

import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import path from "node:path"
import { listRuleFiles } from "@/modules/ai-office/policy"
import { resolveConfigPath } from "@/modules/ai-office/skills"

export async function GET() {
  const auth = await requireAiOfficeApiUser()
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
