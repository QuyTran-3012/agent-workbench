import { Suspense } from "react"
import { notFound } from "next/navigation"

import { KnowledgeGraphTabs } from "@/components/admin/knowledge-graph-tabs"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { getKnowledgeGraphAvailability } from "@/server/knowledge-graph"
import { requireUser } from "@/server/session"

export default async function KnowledgeGraphPage(props: {
  searchParams?: Promise<{ view?: string }>
}) {
  if (!isAdmin(await requireUser())) notFound()
  const [locale, availability, searchParams] = await Promise.all([
    getLocale(),
    getKnowledgeGraphAvailability(),
    props.searchParams,
  ])
  const t = dictionaries[locale]

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-4 p-4 md:p-6 overflow-hidden">
      <header className="flex flex-col gap-1 sm:gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t.nav.knowledgeGraph}
        </h1>
        <p className="text-sm text-muted-foreground">{t.graph.description}</p>
      </header>
      <Suspense
        fallback={
          <div className="h-[calc(100svh-14rem)] min-h-[22rem] sm:min-h-[28rem] md:min-h-[32rem] w-full rounded-xl border border-border bg-card animate-pulse" />
        }
      >
        <KnowledgeGraphTabs
          locale={locale}
          availability={availability}
          initialView={searchParams?.view}
        />
      </Suspense>
    </section>
  )
}
