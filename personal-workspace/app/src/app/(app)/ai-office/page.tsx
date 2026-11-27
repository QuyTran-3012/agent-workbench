import Link from "next/link"
import { notFound } from "next/navigation"
import { Workflow } from "lucide-react"

import { MissionControl } from "@/components/ai-office/mission-control"
import { buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { shortId } from "@/modules/ai-office/display-name"
import { initialMissionState, projectEvents } from "@/modules/ai-office/event-projection"
import { getLatestEvents } from "@/modules/ai-office/events"
import { listPlansService, listProjectsService, listRequestsService, listTasksService } from "@/modules/ai-office/service"
import type { TaskState } from "@/modules/ai-office/types"
import { requireUser } from "@/server/session"

const EVENT_WINDOW = 2000

export default async function AiOfficePage({
  searchParams,
}: {
  searchParams?: Promise<{ project?: string; request?: string }>
} = {}) {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const t = dictionaries[locale]

  const [projects, requests, plans, params] = await Promise.all([
    listProjectsService(),
    listRequestsService(),
    listPlansService(),
    searchParams,
  ])
  const projectById = new Map(projects.map((item) => [item.id, item]))
  const requestById = new Map(requests.map((request) => [request.id, request]))
  const activePlans = plans.flatMap((plan) => {
    const request = requestById.get(plan.requestId)
    const owner = request && projectById.get(request.projectId)
    return plan.status === "active" && request && owner ? [{ plan, request, owner }] : []
  })
  const project = projectById.get(params?.project ?? "") ?? activePlans[0]?.owner ?? projects[0]
  const selectedRequest = activePlans.find(({ request }) =>
    request.id === params?.request && request.projectId === project?.id
  )?.request.id
  const [events, tasks] = project ? await Promise.all([
    getLatestEvents(project.id, EVENT_WINDOW),
    listTasksService({ projectId: project.id }),
  ]) : [[], []]
  const state = project ? projectEvents(initialMissionState(), events) : null
  if (state) {
    for (const task of tasks) {
      const prev = state.tasks[task.id]
      const keepInput = task.state === "NEEDS_INPUT"
      state.tasks[task.id] = {
        key: task.key,
        title: task.title,
        state: task.state as TaskState,
        ...(keepInput && prev?.inputKind ? { inputKind: prev.inputKind } : {}),
        ...(keepInput && prev?.itemLabels ? { itemLabels: prev.itemLabels } : {}),
        ...(keepInput && prev?.reason ? { reason: prev.reason } : {}),
      }
    }
  }
  const contextGroups = activePlans
    .filter(({ owner, request }) => owner.id === project?.id && (!selectedRequest || request.id === selectedRequest))
    .map(({ plan, request }) => ({
      id: request.id,
      title: request.title,
      planId: plan.id,
      tasks: tasks.filter((task) => task.planId === plan.id).map(({ id, key, title }) => ({ id, key, title })),
    }))

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6 overflow-auto">
      <header className="flex flex-col gap-1 sm:gap-2">
        <div className="flex items-center gap-2 text-primary">
          <Workflow className="size-5 shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t.nav.aiOffice}
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {t.aiOffice.title}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t.aiOffice.description}
        </p>
      </header>

      {projects.length > 0 && (
        <nav aria-label={locale === "vi" ? "Dự án AI Office" : "AI Office projects"} className="flex flex-wrap gap-2">
          {projects.map((item) => (
            <Link
              key={item.id}
              href={`/ai-office?project=${encodeURIComponent(item.id)}`}
              aria-current={item.id === project?.id ? "page" : undefined}
              className={buttonVariants({ variant: item.id === project?.id ? "default" : "outline", size: "sm" })}
            >
              {item.name ?? item.key ?? shortId(item.id)}
            </Link>
          ))}
        </nav>
      )}

      {activePlans.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{locale === "vi" ? "Kế hoạch đang hoạt động" : "Active plans"}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {activePlans.map(({ plan, request, owner }) => (
                <li key={plan.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span><strong>{request.title}</strong><span className="ml-2 text-muted-foreground">{owner.name} · v{plan.planVersion}</span></span>
                  <Link
                    href={`/ai-office?project=${encodeURIComponent(owner.id)}&request=${encodeURIComponent(request.id)}`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    {locale === "vi" ? "Xem luồng chạy" : "View workflow"}
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {project && state ? (
        <MissionControl
          key={`${project.id}:${selectedRequest ?? ""}`}
          initialState={state}
          initialContext={selectedRequest}
          contextGroups={contextGroups}
          projectId={project.id}
          labels={t.aiOffice.mission}
        />
      ) : (
        <Card className="border-dashed">
          <CardHeader className="text-center sm:text-left">
            <div className="mx-auto sm:mx-0 mb-2 flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <Workflow className="size-6" aria-hidden="true" />
            </div>
            <CardTitle className="text-lg text-foreground">
              {t.aiOffice.emptyTitle}
            </CardTitle>
            <CardDescription>
              {t.aiOffice.emptyDescription}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/ai-office/settings/projects" className={buttonVariants({ size: "sm" })}>
              {t.aiOffice.createProject}
            </Link>
          </CardContent>
        </Card>
      )}
    </section>
  )
}
