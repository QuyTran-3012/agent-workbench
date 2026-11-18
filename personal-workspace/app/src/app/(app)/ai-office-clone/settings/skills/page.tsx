import "server-only"

import { notFound } from "next/navigation"
import { revalidatePath } from "next/cache"

import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { rescanSkillRegistry, cliReportsSkillLoad, type ValidCli } from "@/modules/ai-office-clone/skills"
import { SkillExecutionPanel } from "@/components/ai-office-clone/skill-execution-panel"
import { prisma } from "@/server/db"
import { requireUser } from "@/server/session"

async function rescan() {
  "use server"
  const user = await requireUser()
  if (!isAdmin(user)) notFound()
  await rescanSkillRegistry(prisma, { actorId: user.id })
  revalidatePath("/ai-office-clone/settings/skills")
}

export default async function AiOfficeCloneSkillsPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const t = dictionaries[await getLocale()].aiOfficeClone.skills
  const rows = await prisma.aiOfficeCloneSkillRegistry.findMany({ orderBy: [{ skillId: "asc" }, { cli: "asc" }] })
  const clis: ValidCli[] = ["claude", "agy", "codex"]
  const bad = rows.filter((r) => r.status !== "ok")

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 overflow-auto p-4 md:p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.title}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t.description}</p>
        <form action={rescan}>
          <button type="submit" className="mt-2 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
            {t.rescan}
          </button>
        </form>
      </header>

      {bad.length > 0 && (
        <div className="rounded-lg border border-destructive/50 p-3 text-sm">
          <h2 className="font-semibold">{t.issuesTitle}</h2>
          <ul className="mt-1 list-disc pl-5">
            {bad.map((r) => (
              <li key={r.id}>
                {r.skillId} ({r.cli}): {r.status}
              </li>
            ))}
          </ul>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.empty}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {clis.map((cli) => (
            <SkillExecutionPanel
              key={cli}
              title={t.panelTitle}
              cli={cli}
              skills={rows.filter((r) => r.cli === cli).map((r) => ({ id: r.skillId, version: r.version, sha256: r.sha256 }))}
              loadReported={cliReportsSkillLoad(cli)}
              labels={{ loadVerified: t.loadVerified, loadUnverified: t.loadUnverified }}
            />
          ))}
        </div>
      )}
    </section>
  )
}
