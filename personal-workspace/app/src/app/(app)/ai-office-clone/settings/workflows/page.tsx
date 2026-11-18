import "server-only"

import { notFound } from "next/navigation"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { loadWorkflows } from "@/modules/ai-office-clone/workflows"
import { requireUser } from "@/server/session"

export default async function AiOfficeCloneWorkflowsPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const t = dictionaries[await getLocale()].aiOfficeClone.workflows
  const workflowsMap = await loadWorkflows()
  const workflows = Array.from(workflowsMap.values())

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 overflow-auto p-4 md:p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.title}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t.description}</p>
      </header>

      {workflows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.empty}</p>
      ) : (
        <div className="rounded-lg border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-left text-muted-foreground">
                <th className="p-3 font-medium">{t.colId}</th>
                <th className="p-3 font-medium">{t.colVersion}</th>
                <th className="p-3 font-medium">{t.colStages}</th>
                <th className="p-3 font-medium">{t.colSha256}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {workflows.map((wf) => (
                <tr key={wf.id} className="hover:bg-muted/30">
                  <td className="p-3 font-mono font-medium">{wf.id}</td>
                  <td className="p-3">v{wf.version}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1">
                      {wf.stages.map((st) => (
                        <span
                          key={st.id}
                          className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground"
                        >
                          {st.id}
                          {st.gate === "human" && " (gate)"}
                          {st.when && " [conditional]"}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="p-3">
                    <code className="text-xs">{wf.sha256?.slice(0, 16)}…</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
