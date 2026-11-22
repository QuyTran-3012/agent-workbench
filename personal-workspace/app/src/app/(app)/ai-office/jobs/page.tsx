import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { Briefcase, ChevronRight, Workflow } from "lucide-react"

import { JobsPanel } from "@/components/ai-office/jobs-panel"
import { getLocale } from "@/lib/get-locale"
import { dictionaries, type Locale } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { listJobs } from "@/modules/jobs-monitor/list"
import { getJobsSummary } from "@/modules/jobs-monitor/summary"
import type { JobView } from "@/modules/jobs-monitor/types"
import { listWorkers } from "@/modules/jobs-monitor/workers"
import { requireUser } from "@/server/session"

export const dynamic = "force-dynamic"

interface JobsPageProps {
  searchParams?: Promise<{
    view?: string
  }>
}

export default async function AiOfficeJobsPage({ searchParams }: JobsPageProps) {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = (await getLocale()) as Locale
  const t = dictionaries[locale]

  const resolvedParams = await searchParams
  const rawView = resolvedParams?.view
  const view: "running" | "queue" | "history" | "workers" =
    rawView === "queue" || rawView === "history" || rawView === "workers"
      ? rawView
      : "running"

  const now = new Date()
  const jobView: JobView = view === "workers" ? "running" : view

  const [page, summary, workers] = await Promise.all([
    listJobs(
      {
        view: jobView,
        source: null,
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 50,
        after: null,
      },
      now
    ),
    getJobsSummary(now),
    listWorkers(now),
  ])

  const initialPage = JSON.parse(JSON.stringify(page))
  const initialSummary = JSON.parse(JSON.stringify(summary))
  const initialWorkers = JSON.parse(JSON.stringify(workers))

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6 overflow-auto">
      {/* Breadcrumb & Header */}
      <header className="flex flex-col gap-2">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link
            href="/ai-office"
            className="flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <Workflow className="size-3.5" />
            {t.nav.aiOffice}
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="font-medium text-foreground flex items-center gap-1">
            <Briefcase className="size-3.5" />
            {t.aiOffice.jobs.title}
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t.aiOffice.jobs.title}
          </h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            {t.aiOffice.jobs.description}
          </p>
        </div>
      </header>

      {/* Main Panel */}
      <JobsPanel
        initialPage={initialPage}
        initialSummary={initialSummary}
        initialWorkers={initialWorkers}
        initialView={view}
        locale={locale}
        labels={t.aiOffice.jobs}
      />
    </section>
  )
}
