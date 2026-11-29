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
  getPlanService,
  listTasksService,
} from "@/modules/ai-office/service"
import { readArtifact } from "@/modules/ai-office/artifacts"
import { parseAndValidateTasksJson, type TaskPlanItem } from "@/modules/ai-office/validation"
import { resolveTaskScope } from "@/modules/ai-office/skill-scope"
import { matchTaskItem } from "@/modules/ai-office/task-execution"
import { requireUser } from "@/server/session"
import { prisma } from "@/server/db"
import { WorkTabs } from "./work-tabs"

interface AiOfficeWorkPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

export default async function AiOfficeWorkPage(props?: AiOfficeWorkPageProps) {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const resolvedParams = props?.searchParams ? await props.searchParams : undefined
  const tabParam = typeof resolvedParams?.tab === "string" ? resolvedParams.tab : undefined
  const initialTab: "requests" | "plans" | "tasks" =
    tabParam === "plans" || tabParam === "tasks" ? tabParam : "requests"
  const initialPlanId =
    typeof resolvedParams?.plan === "string" && resolvedParams.plan.length > 0
      ? resolvedParams.plan
      : undefined
  const initialTaskId =
    typeof resolvedParams?.task === "string" && resolvedParams.task.length > 0
      ? resolvedParams.task
      : undefined

  const locale = await getLocale()
  const t = dictionaries[locale as Locale]

  const rawProjects = await listProjectsService()
  const projects = rawProjects.map((p) => ({
    id: p.id,
    key: p.key,
    name: p.name,
  }))

  const rawRequests = await listRequestsService()
  const rawPlans = await listPlansService()
  // Requests tab = drafts only; a request with a plan lives in the Plans tab
  const planned = new Set(rawPlans.map((p) => p.requestId))
  const initialRequests = rawRequests.filter((r) => !planned.has(r.id)).map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    state: r.state,
    projectId: r.projectId,
    createdAt: r.createdAt.toISOString(),
  }))

  // the list has no relations: load tasks and artifacts per plan so the Plans tab is not empty
  // only the newest plan per request is shown: a re-write replaces the old one
  const current = rawPlans.filter((p) => p.status !== "superseded")
  const detailed = await Promise.all(current.map((p) => getPlanService(p.id)))
  const titles = new Map(rawRequests.map((r) => [r.id, r.title]))
  const plansWithTasks = await Promise.all(
    current.map(async (p, i) => {
      const planDetail = detailed[i]
      const artifacts = (planDetail?.artifacts ?? []).map((a) => ({
        id: a.id,
        path: a.path,
        type: a.type,
        sha256: a.sha256,
        version: a.version,
      }))

      let tasksJsonItems: TaskPlanItem[] = []
      if (p.artifactDir) {
        try {
          const art = artifacts.find((a) => a.path.endsWith("tasks.json"))
          if (art) {
            const { content } = await readArtifact(p.artifactDir, "tasks.json", art.sha256)
            tasksJsonItems = parseAndValidateTasksJson(content)
          }
        } catch {
          // ignore read/parse errors for display
        }
      }

      return {
        id: p.id,
        requestId: p.requestId,
        requestTitle: titles.get(p.requestId),
        planVersion: p.planVersion,
        digest: p.digest,
        status: p.status as "draft" | "active" | "superseded",
        artifactDir: p.artifactDir,
        createdAt: p.createdAt.toISOString(),
        artifacts,
        tasks: (planDetail?.tasks ?? []).map((t) => {
          const scope = resolveTaskScope({
            requiresUi: Boolean(t.requiresUi),
            execution: matchTaskItem(tasksJsonItems, t),
          })
          return {
            id: t.id,
            key: t.key,
            title: t.title,
            phase: t.phase,
            assignedRole: t.assignedRole,
            priority: t.priority,
            state: t.state,
            version: t.version,
            workflowId: t.workflowId,
            requiresUi: t.requiresUi,
            touchesBackend: scope.touchesBackend,
            workflowReason: t.workflowReason,
            browserQaRequested: t.browserQaRequested,
            dependencies: t.dependencies,
          }
        }),
      }
    })
  )

  const rawTasks = await listTasksService()
  // tasks of replaced (superseded) plans are history, not work
  const currentPlanIds = new Set(current.map((p) => p.id))
  const activeTasks = rawTasks.filter((t) => currentPlanIds.has(t.planId))
  const taskIds = activeTasks.map((t) => t.id)

  const taskRunStatsMap = new Map<string, { runCount: number; maxStartedAt: Date | null }>()
  const lastFailedStageMap = new Map<string, string>()
  const approvedPlanIds = new Set<string>()

  if (currentPlanIds.size > 0) {
    const planApprovals = await prisma.aiOfficeApproval.findMany({
      where: {
        scope: "plan",
        targetId: { in: Array.from(currentPlanIds) },
        action: "approve",
      },
      select: { targetId: true },
    })
    for (const row of planApprovals) {
      approvedPlanIds.add(row.targetId)
    }
  }

  if (taskIds.length > 0) {
    const runStats = await prisma.aiOfficeTaskRun.groupBy({
      by: ["taskId"],
      where: { taskId: { in: taskIds } },
      _count: { _all: true },
      _max: { startedAt: true },
    })

    for (const stat of runStats) {
      taskRunStatsMap.set(stat.taskId, {
        runCount: stat._count._all,
        maxStartedAt: stat._max.startedAt,
      })
    }

    const failedAgentRuns = await prisma.aiOfficeAgentRun.findMany({
      where: {
        taskRun: { taskId: { in: taskIds } },
        status: "failed",
      },
      select: {
        stage: true,
        startedAt: true,
        taskRun: {
          select: {
            taskId: true,
            startedAt: true,
          },
        },
      },
      orderBy: { startedAt: "desc" },
    })

    for (const row of failedAgentRuns) {
      const taskId = row.taskRun?.taskId
      if (!taskId) continue
      const maxStartedAt = taskRunStatsMap.get(taskId)?.maxStartedAt
      if (
        maxStartedAt &&
        row.taskRun?.startedAt &&
        row.taskRun.startedAt.getTime() === maxStartedAt.getTime()
      ) {
        if (!lastFailedStageMap.has(taskId)) {
          lastFailedStageMap.set(taskId, row.stage)
        }
      }
    }
  }

  const initialPlans = plansWithTasks.map((plan) => ({
    ...plan,
    approved: approvedPlanIds.has(plan.id),
    runCount: plan.tasks.reduce(
      (sum, task) => sum + (taskRunStatsMap.get(task.id)?.runCount ?? 0),
      0
    ),
  }))

  const initialTasks = activeTasks.map((t) => ({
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
    runCount: taskRunStatsMap.get(t.id)?.runCount ?? 0,
    lastFailedStage: lastFailedStageMap.get(t.id) ?? null,
  }))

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
            <Layers className="size-3.5" />
            {t.aiOffice.work.title}
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t.aiOffice.work.title}
          </h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            {t.aiOffice.work.description}
          </p>
        </div>
      </header>

      {/* Main Work Tabs Dashboard */}
      <WorkTabs
        key={initialTab}
        projects={projects}
        initialRequests={initialRequests}
        initialPlans={initialPlans}
        initialTasks={initialTasks}
        initialTab={initialTab}
        initialPlanId={initialPlanId}
        initialTaskId={initialTaskId}
        labels={t.aiOffice.work}
        locale={locale}
      />
    </section>
  )
}
