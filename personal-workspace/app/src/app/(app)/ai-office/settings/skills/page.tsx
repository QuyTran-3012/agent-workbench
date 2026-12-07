import "server-only"

import { Fragment } from "react"
import { notFound } from "next/navigation"
import { revalidatePath } from "next/cache"

import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { rescanSkillRegistry, groupSkillsForDisplay, groupSkillRowsByRole } from "@/modules/ai-office/skills"
import { prisma } from "@/server/db"
import { requireUser } from "@/server/session"

async function rescan() {
  "use server"
  const user = await requireUser()
  if (!isAdmin(user)) notFound()
  await rescanSkillRegistry(prisma, { actorId: user.id })
  revalidatePath("/ai-office/settings/skills")
}

export default async function AiOfficeSkillsPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const t = dictionaries[locale].aiOffice.skills

  const [registryRows, agentProfiles] = await Promise.all([
    prisma.aiOfficeSkillRegistry.findMany({
      orderBy: [{ skillId: "asc" }, { cli: "asc" }],
    }),
    prisma.aiOfficeAgentProfile.findMany({
      where: { projectId: null, enabled: true },
      select: { role: true, skills: true },
    }),
  ])

  const bad = registryRows.filter((r) => r.status !== "ok")
  const displayRows = groupSkillsForDisplay(registryRows, agentProfiles, locale)
  const roleGroups = groupSkillRowsByRole(displayRows)
  const hasUnreportedCli = displayRows.some((r) => r.clis.some((c) => !c.reportsSkillLoad))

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

      {displayRows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.empty}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="w-full overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[800px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3">{t.colSkill}</th>
                  <th className="px-4 py-3">{t.colDescription}</th>
                  <th className="px-4 py-3">{t.colSupportedClis}</th>
                  <th className="px-4 py-3">{t.colRoles}</th>
                  <th className="px-4 py-3">{t.colPriority}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {roleGroups.map((group) => (
                  <Fragment key={group.role ?? "__unassigned"}>
                    <tr className="bg-muted/40">
                      <th
                        colSpan={5}
                        scope="colgroup"
                        className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-foreground"
                      >
                        {group.role ?? t.groupUnassigned}
                        <span className="ml-2 font-normal normal-case text-muted-foreground">
                          ({group.rows.length})
                        </span>
                      </th>
                    </tr>
                    {group.rows.map((row) => (
                  <tr key={`${group.role ?? "__unassigned"}:${row.skillId}`} className="hover:bg-muted/30">
                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-col gap-0.5">
                        <div className="font-medium text-foreground">
                          {row.skillId}{" "}
                          <span className="font-mono text-xs text-muted-foreground font-normal">
                            v{row.version}
                          </span>
                        </div>
                        <div
                          className="text-xs font-mono text-muted-foreground truncate max-w-[220px]"
                          title={row.clis.map((c) => `${c.cli}: ${c.sha256} (${c.status})`).join("\n")}
                        >
                          {row.clis[0]?.sha256 ? `${row.clis[0].sha256.slice(0, 8)}…` : "—"}
                        </div>
                        {row.hasIssues && (
                          <div className="text-xs text-destructive">
                            {row.clis
                              .filter((c) => c.status !== "ok")
                              .map((c) => `${c.cli}: ${c.status}`)
                              .join(", ")}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top text-muted-foreground max-w-sm">
                      {row.description || "—"}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-wrap gap-1.5">
                        {row.clis.map((c) => (
                          <span
                            key={c.cli}
                            title={`${c.cli}: ${c.status === "ok" ? t.statusOk : c.status} (${c.reportsSkillLoad ? t.loadVerified : t.loadUnverified})`}
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-mono ${
                              c.status !== "ok"
                                ? "border-destructive/40 bg-destructive/15 text-destructive"
                                : "border-border bg-muted/40 text-foreground"
                            }`}
                          >
                            <span>{c.cli}</span>
                            {!c.reportsSkillLoad && (
                              <span className="text-[10px] text-muted-foreground" title={t.loadUnverified}>
                                *
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      {row.roles.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {row.roles.map((role) => (
                            <span
                              key={role}
                              className="inline-block rounded bg-secondary px-2 py-0.5 text-xs text-secondary-foreground"
                            >
                              {role}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      {group.role && row.rolePriority[group.role] ? (
                        <span
                          className={`inline-flex min-w-8 justify-center rounded border px-2 py-0.5 font-mono text-xs ${
                            row.rolePriority[group.role] === 1
                              ? "border-primary/40 bg-primary/10 text-primary"
                              : "border-border bg-muted/40 text-foreground"
                          }`}
                        >
                          #{row.rolePriority[group.role]}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {hasUnreportedCli && (
            <p className="text-xs text-muted-foreground">
              {t.loadUnverifiedNote}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
