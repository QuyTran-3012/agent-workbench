import { notFound } from "next/navigation"

import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { hasKnowledgeGraph } from "@/server/knowledge-graph"
import { requireUser } from "@/server/session"

export default async function KnowledgeGraphPage() {
  if (!isAdmin(await requireUser())) notFound()
  const [locale, available] = await Promise.all([
    getLocale(),
    hasKnowledgeGraph(),
  ])
  const t = dictionaries[locale]

  return (
    <section className="flex min-w-0 flex-1 flex-col gap-4 p-4 md:p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">{t.nav.knowledgeGraph}</h1>
        <p className="text-muted-foreground">{t.graph.description}</p>
      </header>
      {available ? (
        <iframe
          src="/api/admin/knowledge-graph"
          title={t.nav.knowledgeGraph}
          sandbox="allow-scripts allow-downloads"
          referrerPolicy="no-referrer"
          className="h-[calc(100svh-13rem)] min-h-[30rem] w-full rounded-xl border bg-card"
        />
      ) : (
        <div className="rounded-xl border bg-card p-6">
          <h2 className="font-medium">{t.graph.unavailable}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t.graph.unavailableDescription}
          </p>
        </div>
      )}
    </section>
  )
}
