import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronDown, ChevronRight, Rocket, Workflow } from "lucide-react"

import { DeployHistory } from "@/components/ai-office/deploy-history"
import { ReleasePanel, type ReleaseRow } from "@/components/ai-office/release-panel"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { currentReleaseDigest, deployConfigured } from "@/modules/ai-office/deploy"
import {
  filterDeployHistoryRows,
  listDeployHistory,
  summarizeDeployHistory,
  type DeployHistoryStatusFilter,
} from "@/modules/ai-office/deploy-history"
import { prisma } from "@/server/db"
import { requireUser } from "@/server/session"

interface AiOfficeReleasesPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

function normalizeStatusFilter(value: string | undefined): DeployHistoryStatusFilter | undefined {
  if (value === "deployed" || value === "failed" || value === "skipped") {
    return value
  }
  return undefined
}

export default async function AiOfficeReleasesPage(props?: AiOfficeReleasesPageProps) {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = (await getLocale()) === "vi" ? "vi" : "en"
  const t = dictionaries[locale]
  const labels = t.aiOffice.releases

  const resolvedParams = props?.searchParams ? await props.searchParams : undefined
  const getParam = (key: string) => {
    const val = resolvedParams?.[key]
    return typeof val === "string" ? val.trim() || undefined : undefined
  }

  const projectParam = getParam("project")
  const selectedStatus = normalizeStatusFilter(getParam("status"))

  const [projects, rows] = await Promise.all([
    prisma.aiOfficeProject.findMany({
      orderBy: { key: "asc" },
      select: { id: true, key: true, name: true },
    }),
    prisma.aiOfficeRelease.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { task: { include: { project: true } } },
    }),
  ])

  const matchedProject = projectParam
    ? projects.find((p) => p.id === projectParam || p.key === projectParam)
    : undefined
  const selectedProjectId = matchedProject?.id ?? projectParam

  const allDeployRows = await listDeployHistory({
    projectId: selectedProjectId,
    limit: 100,
  })
  const summary = summarizeDeployHistory(allDeployRows)
  const deployRows = filterDeployHistoryRows(allDeployRows, selectedStatus)

  const releases: ReleaseRow[] = rows.map((r) => {
    const raw = r.task.project.deployConfig
    const cur = currentReleaseDigest(r, raw)
    return {
      id: r.id,
      taskId: r.taskId,
      sha: r.sha,
      target: r.target,
      state: r.state,
      digest: cur.digest,
      fresh: cur.fresh,
      configured: deployConfigured(raw, r.target as "staging" | "production"),
    }
  })

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 overflow-auto p-4 md:p-6">
      <header className="flex flex-col gap-2">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link
            href="/ai-office"
            className="flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <Workflow className="size-3.5" aria-hidden="true" />
            {t.nav.aiOffice}
          </Link>
          <ChevronRight className="size-3.5" aria-hidden="true" />
          <span className="flex items-center gap-1 font-medium text-foreground">
            <Rocket className="size-3.5" aria-hidden="true" />
            {labels.title}
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {labels.title}
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{labels.description}</p>
        </div>
      </header>

      <DeployHistory
        rows={deployRows}
        projects={projects}
        selectedProject={selectedProjectId}
        selectedStatus={selectedStatus}
        summary={summary}
        labels={labels}
        locale={locale}
      />

      <details
        open={releases.length > 0}
        data-testid="manual-releases-section"
        className="group rounded-xl border bg-card text-card-foreground"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold select-none">
          <span className="flex items-center gap-2">
            <ChevronDown
              className="size-4 text-muted-foreground transition-transform group-open:rotate-0 -rotate-90"
              aria-hidden="true"
            />
            <span>{labels.manualReleasesTitle}</span>
          </span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-normal tabular-nums text-muted-foreground">
            {releases.length}
          </span>
        </summary>
        <div className="border-t px-4 py-4">
          <ReleasePanel releases={releases} locale={locale} />
        </div>
      </details>
    </section>
  )
}
