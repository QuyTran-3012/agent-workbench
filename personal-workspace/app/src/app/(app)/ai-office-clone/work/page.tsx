import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, Layers, Workflow } from "lucide-react"

import { getLocale } from "@/lib/get-locale"
import { dictionaries, type Locale } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import {
  listProjectsService,
  listRequestsService,
  listPlansService,
  listTasksService,
} from "@/modules/ai-office-clone/service"
import { requireUser } from "@/server/session"
import { WorkTabs } from "./work-tabs"

export default async function AiOfficeCloneWorkPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const t = dictionaries[locale as Locale]

  const rawProjects = await listProjectsService()
  const projects = rawProjects.map((p) => ({
    id: p.id,
    key: p.key,
    name: p.name,
  }))

  const rawRequests = await listRequestsService()
  const initialRequests = rawRequests.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    state: r.state,
    projectId: r.projectId,
    createdAt: r.createdAt.toISOString(),
  }))

  const rawPlans = await listPlansService()
  const initialPlans = rawPlans.map((p) => ({
    id: p.id,
    requestId: p.requestId,
    planVersion: p.planVersion,
    digest: p.digest,
    status: p.status as "draft" | "active" | "superseded",
    artifactDir: p.artifactDir,
    createdAt: p.createdAt.toISOString(),
  }))

  const rawTasks = await listTasksService()
  const initialTasks = rawTasks.map((t) => ({
    id: t.id,
    key: t.key,
    title: t.title,
    phase: t.phase,
    assignedRole: t.assignedRole,
    priority: t.priority,
    state: t.state,
    version: t.version,
    projectId: t.projectId,
    planId: t.planId,
  }))

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6 overflow-auto">
      {/* Breadcrumb & Header */}
      <header className="flex flex-col gap-2">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link
            href="/ai-office-clone"
            className="flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <Workflow className="size-3.5" />
            {t.nav.aiOfficeClone}
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="font-medium text-foreground flex items-center gap-1">
            <Layers className="size-3.5" />
            {t.aiOfficeClone.work.title}
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t.aiOfficeClone.work.title}
          </h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            {t.aiOfficeClone.work.description}
          </p>
        </div>
      </header>

      {/* Main Work Tabs Dashboard */}
      <WorkTabs
        projects={projects}
        initialRequests={initialRequests}
        initialPlans={initialPlans}
        initialTasks={initialTasks}
      />
    </section>
  )
}
