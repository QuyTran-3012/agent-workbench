import "server-only"

import { requireAiOfficeCloneApiUser } from "@/modules/ai-office-clone/access"
import { loadWorkflows } from "@/modules/ai-office-clone/workflows"

export async function GET() {
  const auth = await requireAiOfficeCloneApiUser()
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
