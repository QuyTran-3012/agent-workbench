import Link from "next/link"
import { notFound } from "next/navigation"
import { Workflow } from "lucide-react"

import { MissionControl, type ContextRunStats } from "@/components/ai-office/mission-control"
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
import { extractPlanLabel } from "@/modules/ai-office/plan-progress"
import { listPlansService, listProjectsService, listRequestsService, listTasksService } from "@/modules/ai-office/service"
import type { TaskState } from "@/modules/ai-office/types"
import { prisma } from "@/server/db"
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
  const allActivePlans = plans.flatMap((plan) => {
    const request = requestById.get(plan.requestId)
    const owner = request && projectById.get(request.projectId)
    return plan.status === "active" && request && owner ? [{ plan, request, owner }] : []
  })
  const project = projectById.get(params?.project ?? "") ?? allActivePlans[0]?.owner ?? projects[0]
  const activePlans = project
    ? allActivePlans.filter(({ owner }) => owner.id === project.id)
    : allActivePlans
  const selectedRequest = activePlans.find(({ request }) =>
    request.id === params?.request && request.projectId === project?.id
  )?.request.id
  const [events, tasks, agentRuns] = project ? await Promise.all([
    getLatestEvents(project.id, EVENT_WINDOW),
    listTasksService({ projectId: project.id }),
    prisma.aiOfficeAgentRun.findMany({
      where: {
        OR: [
          { request: { projectId: project.id } },
          { taskRun: { task: { plan: { request: { projectId: project.id } } } } },
        ],
      },
      select: {
        requestId: true,
        inputTokens: true,
        outputTokens: true,
        costUsd: true,
        taskRun: { select: { taskId: true } },
      },
    }),
  ]) : [[], [], []]
  const contextStats: Record<string, ContextRunStats> = {}
  for (const run of agentRuns) {
    const ctxId = run.taskRun?.taskId ?? run.requestId
    if (!ctxId) continue
    const entry = contextStats[ctxId] ?? {
      runs: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: null,
      hasUsage: false,
    }
    entry.runs += 1
    if (typeof run.inputTokens === "number" || typeof run.outputTokens === "number") {
      entry.hasUsage = true
      entry.inputTokens += run.inputTokens ?? 0
      entry.outputTokens += run.outputTokens ?? 0
    }
    if (typeof run.costUsd === "number") {
      entry.hasUsage = true
      entry.costUsd = (entry.costUsd ?? 0) + run.costUsd
    }
    contextStats[ctxId] = entry
  }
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
  const usesIntegrationBranch = Boolean(
    project?.deployConfig &&
      typeof project.deployConfig === "object" &&
      typeof (project.deployConfig as { integrationBranch?: unknown }).integrationBranch === "string" &&
      (project.deployConfig as { integrationBranch: string }).integrationBranch.trim().length > 0
  )
  const planLabelByPlanId = new Map<string, string>()
  for (const p of plans) {
    const reqTitle = requestById.get(p.requestId)?.title
    if (reqTitle) {
      planLabelByPlanId.set(p.id, extractPlanLabel(reqTitle))
    }
  }
  const taskPlanIdByTaskId = new Map(tasks.map((t) => [t.id, t.planId]))

  const contextGroups = activePlans
    .filter(({ owner }) => owner.id === project?.id)
    .map(({ plan, request }) => ({
      id: request.id,
      title: request.title,
      planId: plan.id,
      ...(plan.createdAt ? { createdAt: plan.createdAt } : {}),
      tasks: tasks
        .filter((task) => task.planId === plan.id)
        .map(({ id, key, title, state, requiresUi, browserQaRequested, dependencies }) => ({
          id,
          key,
          title,
          state,
          requiresUi: Boolean(requiresUi ?? request.requiresUi ?? false),
          browserQaRequested: Boolean(browserQaRequested ?? false),
          dependsOn: (dependencies ?? []).map((dep) => {
            const { dependsOnTask } = dep
            const depTaskId =
              dependsOnTask.id ??
              ("dependsOnTaskId" in dep && typeof dep.dependsOnTaskId === "string"
                ? dep.dependsOnTaskId
                : undefined)
            const depPlanId =
              ("planId" in dependsOnTask && typeof dependsOnTask.planId === "string"
                ? dependsOnTask.planId
                : undefined) ?? (depTaskId ? taskPlanIdByTaskId.get(depTaskId) : undefined)
            const isExternal = Boolean(depPlanId && depPlanId !== plan.id)
            const planLabel = depPlanId ? planLabelByPlanId.get(depPlanId) : undefined
            return {
              key: dependsOnTask.key,
              state: dependsOnTask.state,
              ...("merged" in dependsOnTask && typeof dependsOnTask.merged === "boolean"
                ? { merged: dependsOnTask.merged }
                : {}),
              ...(planLabel ? { planLabel } : {}),
              ...(isExternal ? { isExternal: true } : {}),
            }
          }),
        })),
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
        <nav aria-label={t.aiOffice.projectsNav} className="flex flex-wrap gap-2">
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

      {project && state ? (
        <MissionControl
          key={`${project.id}:${selectedRequest ?? ""}`}
          initialState={state}
          initialContext={selectedRequest}
          contextGroups={contextGroups}
          contextStats={contextStats}
          usesIntegrationBranch={usesIntegrationBranch}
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
