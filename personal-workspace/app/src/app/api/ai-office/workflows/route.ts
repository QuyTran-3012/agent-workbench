import "server-only"

import { requireAiOfficeApiUser } from "@/modules/ai-office/access"
import { loadWorkflows } from "@/modules/ai-office/workflows"

export async function GET() {
  const auth = await requireAiOfficeApiUser()
  if (auth.error) return auth.error

  try {
    const workflows = await loadWorkflows()
    const data = Array.from(workflows.values())
    return Response.json({ ok: true, data })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Workflows unreadable"
    return Response.json(
      { ok: false, error: message, code: "WORKFLOWS_ERROR" },
      { status: 500 }
    )
  }
}
