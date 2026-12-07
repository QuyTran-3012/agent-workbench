import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { Activity, ChevronRight, Server } from "lucide-react"

import { RuntimePanel } from "@/components/ai-office/runtime-panel"
import { getLocale } from "@/lib/get-locale"
import { dictionaries, type Locale } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { listWorkers } from "@/modules/jobs-monitor/workers"
import { getRuntimeSnapshot } from "@/modules/runtime-ops/repository"
import { requireUser } from "@/server/session"

export const dynamic = "force-dynamic"

export default async function ServicesPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = (await getLocale()) as Locale
  const t = dictionaries[locale]

  const now = new Date()
  const [snapshot, workerRows] = await Promise.all([
    getRuntimeSnapshot(now),
    listWorkers(now),
  ])
  const initial = JSON.parse(JSON.stringify(snapshot))
  const initialJobStats = JSON.parse(JSON.stringify(workerRows))

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6 overflow-auto">
      {/* Breadcrumb & Header */}
      <header className="flex flex-col gap-2">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link
            href="/operations"
            className="flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <Activity className="size-3.5" />
            {t.nav.operations}
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="font-medium text-foreground flex items-center gap-1">
            <Server className="size-3.5" />
            {t.operations.nav.services}
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t.aiOffice.runtime.title}
          </h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            {t.aiOffice.runtime.description}
          </p>
        </div>
      </header>

      {/* Main Panel */}
      <RuntimePanel
        initial={initial}
        locale={locale}
        labels={t.aiOffice.runtime}
        initialJobStats={initialJobStats}
      />
    </section>
  )
}
