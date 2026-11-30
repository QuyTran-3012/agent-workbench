import "server-only"

import path from "node:path"
import { notFound } from "next/navigation"

import { ProjectMemoryPanel } from "@/components/ai-office/project-memory-panel"
import { RulesTable } from "@/components/ai-office/rules-table"
import { getLocale } from "@/lib/get-locale"
import { dictionaries, type Locale } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { listRuleFiles } from "@/modules/ai-office/policy"
import { resolveConfigPath } from "@/modules/ai-office/skills"
import { prisma } from "@/server/db"
import { requireUser } from "@/server/session"

export default async function AiOfficeRulesPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const t = dictionaries[locale as Locale].aiOffice.rules
  const files = await listRuleFiles(path.dirname(resolveConfigPath("rules/global.md")), {
    includeContent: true,
  })

  const projects = await prisma.aiOfficeProject.findMany({
    orderBy: { key: "asc" },
    select: { id: true, name: true },
  })

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 overflow-auto p-4 md:p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t.title}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t.description}</p>
      </header>
      <RulesTable files={files} locale={locale} />
      <ProjectMemoryPanel projects={projects} labels={t.memory} />
    </section>
  )
}
