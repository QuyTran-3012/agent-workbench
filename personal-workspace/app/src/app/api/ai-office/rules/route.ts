import "server-only"

import { NextRequest } from "next/server"
import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import path from "node:path"
import { listRuleFiles } from "@/modules/ai-office/policy"
import { resolveConfigPath } from "@/modules/ai-office/skills"

export async function GET(req?: NextRequest) {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error
  if (auth.user.role !== "admin") {
    return Response.json({ ok: false, error: "Forbidden", code: "FORBIDDEN" }, { status: 403 })
  }
  try {
    const includeContent = req?.nextUrl?.searchParams?.get("include") === "content"
    const rulesDir = path.dirname(resolveConfigPath("rules/global.md"))
    return Response.json({
      ok: true,
      data: await listRuleFiles(rulesDir, { includeContent }),
    })
  } catch {
    return Response.json({ ok: false, error: "Rules unreadable", code: "RULES_ERROR" }, { status: 500 })
  }
}
