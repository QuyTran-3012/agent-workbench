import "server-only"

import { NextRequest } from "next/server"
import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import path from "node:path"
import { listRuleFiles } from "@/modules/ai-office/policy"
import { buildRulesCatalogueView } from "@/modules/ai-office/run-context-view"
import { resolveConfigPath } from "@/modules/ai-office/skills"

export async function GET(req?: NextRequest) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error
  if (auth.user.role !== "admin") {
    return Response.json({ ok: false, error: "Forbidden", code: "FORBIDDEN" }, { status: 403 })
  }
  try {
    const include = req?.nextUrl?.searchParams?.get("include")
    const includeContent = include === "content"
    const rulesDir = path.dirname(resolveConfigPath("rules/global.md"))
    const listed = await listRuleFiles(rulesDir, { includeContent })
    // Default stays an array of rule files (existing UI); catalogue is the bounded, body-free read model.
    return Response.json({
      ok: true,
      data: include === "catalogue" ? buildRulesCatalogueView(listed) : listed,
    })
  } catch {
    return Response.json({ ok: false, error: "Rules unreadable", code: "RULES_ERROR" }, { status: 500 })
  }
}
