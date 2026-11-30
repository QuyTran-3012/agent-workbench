"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Layers, FileText, ListTodo, Plus, ArrowRight, ChevronDown, ChevronRight } from "lucide-react"
import { IntakeForm, type IntakePlanResult } from "@/components/ai-office/intake-form"
import { PlanViewer, type PlanData, type PlanViewerLabels } from "@/components/ai-office/plan-viewer"
import { TaskDetail, type TaskDetailProps } from "@/components/ai-office/task-detail"
import { shortId } from "@/modules/ai-office/display-name"
import {
  computePlanProgress,
  extractPlanLabel,
  formatBlockingDeps,
  type PlanProgressLabels,
} from "@/modules/ai-office/plan-progress"
import { clearFinishedRunAllTasks } from "@/modules/ai-office/run-all-store"
import { compareTaskKeys, formatTaskStateLabel } from "@/modules/ai-office/task-sort"

export interface WorkTabsLabels {
  tabsAriaLabel?: string
  draftsTab?: string
  plansTab?: string
  tasksTab?: string
  newRequest?: string
  closeForm?: string
  draftsHeading?: string
  generatePlanShort?: string
  generatePlanError?: string
  emptyRequests?: string
  otherPlan?: string
  tasksCount?: string
  showCancelled?: string
  filterByPlanAriaLabel?: string
  allPlans?: string
  runCount?: string
  groupProgress?: string
  waitingFor?: string
  rolePrefix?: string
  ranCount?: string
  failedAtStage?: string
  notRun?: string
  emptyTasks?: string
  states?: Record<string, string>
  planProgress?: PlanProgressLabels
  planViewer?: PlanViewerLabels
}

export interface WorkRequestItem {
  id: string
  title: string
  body?: string
  state?: string
  projectId?: string
  createdAt?: string
}

export type WorkTaskItem = NonNullable<TaskDetailProps["task"]> & {
  runCount?: number
  lastFailedStage?: string | null
}

export interface WorkTabsProps {
  projects: Array<{ id: string; key: string; name: string }>
  initialRequests: WorkRequestItem[]
  initialPlans: PlanData[]
  initialTasks: WorkTaskItem[]
  initialTab?: "requests" | "plans" | "tasks"
  initialPlanId?: string
  initialTaskId?: string
  labels?: WorkTabsLabels
  locale?: string
}

function updateWorkUrl(updates: {
  tab?: "requests" | "plans" | "tasks"
  plan?: string | null
  task?: string | null
}) {
  if (typeof window === "undefined") return
  const url = new URL(window.location.href)
  if (updates.tab !== undefined) {
    url.searchParams.set("tab", updates.tab)
  }
  if (updates.plan !== undefined) {
    if (updates.plan) {
      url.searchParams.set("plan", updates.plan)
    } else {
      url.searchParams.delete("plan")
    }
  }
  if (updates.task !== undefined) {
    if (updates.task) {
      url.searchParams.set("task", updates.task)
    } else {
      url.searchParams.delete("task")
    }
  }
  window.history.replaceState(null, "", url.toString())
}

export function WorkTabs({
  projects,
  initialRequests,
  initialPlans,
  initialTasks,
  initialTab = "requests",
  initialPlanId,
  initialTaskId,
  labels,
  locale,
}: WorkTabsProps) {
  const router = useRouter()
  const [activeTab, setActiveTab] = React.useState<"requests" | "plans" | "tasks">(initialTab)
  const [showIntakeForm, setShowIntakeForm] = React.useState(false)

  const [addedRequests, setAddedRequests] = React.useState<WorkRequestItem[]>([])
  const [removedRequestIds, setRemovedRequestIds] = React.useState<Set<string>>(() => new Set())
  const [addedPlans, setAddedPlans] = React.useState<PlanData[]>([])
  const [addedTasks, setAddedTasks] = React.useState<WorkTaskItem[]>([])

  const initialRequestIds = React.useMemo(
    () => new Set(initialRequests.map((r) => r.id)),
    [initialRequests]
  )
  const requests = React.useMemo(
    () => [
      ...addedRequests.filter((r) => !initialRequestIds.has(r.id) && !removedRequestIds.has(r.id)),
      ...initialRequests.filter((r) => !removedRequestIds.has(r.id)),
    ],
    [addedRequests, initialRequests, initialRequestIds, removedRequestIds]
  )

  const initialPlanIds = React.useMemo(() => new Set(initialPlans.map((p) => p.id)), [initialPlans])
  const initialPlanRequestIds = React.useMemo(
    () => new Set(initialPlans.map((p) => p.requestId)),
    [initialPlans]
  )
  const plans = React.useMemo(
    () => [
      ...addedPlans.filter((p) => !initialPlanIds.has(p.id) && !initialPlanRequestIds.has(p.requestId)),
      ...initialPlans,
    ],
    [addedPlans, initialPlans, initialPlanIds, initialPlanRequestIds]
  )

  const initialTaskIds = React.useMemo(() => new Set(initialTasks.map((t) => t.id)), [initialTasks])
  const allTasks = React.useMemo(
    () => [...addedTasks.filter((t) => !initialTaskIds.has(t.id)), ...initialTasks],
    [addedTasks, initialTasks, initialTaskIds]
  )

  const [taskPlanId, setTaskPlanId] = React.useState("")
  const [showCancelled, setShowCancelled] = React.useState(false)
  const [toggledPlanGroups, setToggledPlanGroups] = React.useState<Record<string, boolean>>({})
  const tasks = allTasks.filter(
    (t) =>
      (showCancelled || t.state !== "CANCELLED") &&
      (!taskPlanId || (t as { planId?: string }).planId === taskPlanId)
  )

  const { planTaskDepsById, taskPlanIdById, planLabelByPlanId } = React.useMemo(() => {
    const depsMap = new Map<string, WorkTaskItem["dependencies"]>()
    const taskPlanMap = new Map<string, string>()
    const labelMap = new Map<string, string>()
    for (const plan of plans) {
      const planTitle = plan.requestTitle ?? shortId(plan.requestId)
      labelMap.set(plan.id, extractPlanLabel(planTitle))
      for (const t of plan.tasks ?? []) {
        taskPlanMap.set(t.id, plan.id)
        if (t.dependencies) {
          depsMap.set(
            t.id,
            t.dependencies as WorkTaskItem["dependencies"]
          )
        }
      }
    }
    for (const t of allTasks) {
      if (t.planId && !taskPlanMap.has(t.id)) {
        taskPlanMap.set(t.id, t.planId)
      }
    }
    return {
      planTaskDepsById: depsMap,
      taskPlanIdById: taskPlanMap,
      planLabelByPlanId: labelMap,
    }
  }, [allTasks, plans])

  const taskGroups = React.useMemo(() => {
    const planById = new Map(plans.map((p, idx) => [p.id, { plan: p, order: idx }]))
    const grouped = new Map<string, WorkTaskItem[]>()
    for (const task of tasks) {
      const groupId = task.planId ?? "__other__"
      const list = grouped.get(groupId)
      if (list) {
        list.push(task)
      } else {
        grouped.set(groupId, [task])
      }
    }

    const allByPlan = new Map<string, WorkTaskItem[]>()
    for (const task of allTasks) {
      const groupId = task.planId ?? "__other__"
      const list = allByPlan.get(groupId)
      if (list) {
        list.push(task)
      } else {
        allByPlan.set(groupId, [task])
      }
    }

    return Array.from(grouped.entries())
      .sort(([idA], [idB]) => {
        const orderA = planById.get(idA)?.order ?? Number.MAX_SAFE_INTEGER
        const orderB = planById.get(idB)?.order ?? Number.MAX_SAFE_INTEGER
        return orderA - orderB
      })
      .map(([groupId, groupTasks]) => {
        const planEntry = planById.get(groupId)?.plan
        const title = planEntry
          ? (planEntry.requestTitle ?? shortId(planEntry.requestId))
          : (labels?.otherPlan ?? "Kế hoạch khác")
        const sortedTasks = [...groupTasks].sort((a, b) => compareTaskKeys(a.key, b.key))
        const fullGroupTasks = allByPlan.get(groupId) ?? sortedTasks
        const progress = computePlanProgress(
          {
            id: groupId,
            title,
            tasks: fullGroupTasks,
          },
          { labels: labels?.planProgress }
        )
        const defaultCollapsed =
          fullGroupTasks.length > 0 &&
          fullGroupTasks.every((t) => t.state === "COMPLETED" || t.state === "CANCELLED")
        return {
          id: groupId,
          title,
          tasks: sortedTasks,
          completed: progress.completed,
          total: progress.total,
          defaultCollapsed,
        }
      })
  }, [allTasks, labels?.otherPlan, labels?.planProgress, plans, tasks])

  const [selectedPlanId, setSelectedPlanId] = React.useState<string | undefined>(() =>
    initialPlanId && initialPlans.some((p) => p.id === initialPlanId)
      ? initialPlanId
      : initialPlans[0]?.id
  )
  const effectivePlanId =
    selectedPlanId && plans.some((p) => p.id === selectedPlanId) ? selectedPlanId : plans[0]?.id

  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(() =>
    initialTaskId && initialTasks.some((t) => t.id === initialTaskId) ? initialTaskId : null
  )
  const [fallbackTask, setFallbackTask] = React.useState<WorkTaskItem | null>(null)
  const selectedTask = selectedTaskId
    ? (allTasks.find((t) => t.id === selectedTaskId) ??
      (fallbackTask?.id === selectedTaskId ? fallbackTask : null))
    : null

  const selectTab = (nextTab: "requests" | "plans" | "tasks") => {
    setActiveTab(nextTab)
    setSelectedTaskId(null)
    setFallbackTask(null)
    updateWorkUrl({
      tab: nextTab,
      task: null,
      ...(nextTab === "plans" && effectivePlanId ? { plan: effectivePlanId } : {}),
    })
  }

  const handleSelectPlan = (nextPlanId: string) => {
    setSelectedPlanId(nextPlanId)
    updateWorkUrl({ tab: "plans", plan: nextPlanId })
  }

  const handleSelectTask = (task: WorkTaskItem) => {
    setSelectedTaskId(task.id)
    setFallbackTask(task)
    updateWorkUrl({ tab: "tasks", task: task.id })
  }

  const handleRequestCreated = (newReq: WorkRequestItem) => {
    setAddedRequests((prev) => [newReq, ...prev])
  }

  const handlePlanGenerated = (pipelineResult: IntakePlanResult) => {
    const newTasks: WorkTaskItem[] = pipelineResult.createdTasks.map((t) => ({
      id: t.id,
      key: t.key,
      title: t.title,
      phase: "implementation",
      assignedRole: "developer",
      priority: "high",
      state: "WAITING_APPROVAL",
      version: 1,
    }))

    const newPlan: PlanData = {
      id: pipelineResult.planId,
      requestId: pipelineResult.requestId,
      requestTitle: requests.find((r) => r.id === pipelineResult.requestId)?.title,
      planVersion: pipelineResult.planVersion,
      digest: pipelineResult.digest,
      status: "active",
      artifacts: Object.entries(pipelineResult.artifacts).map(([name, art]) => ({
        id: name,
        path: art.path,
        type: name.endsWith(".json") ? "application/json" : "text/markdown",
        sha256: art.sha256,
      })),
      tasks: newTasks,
    }

    setRemovedRequestIds((prev) => {
      const next = new Set(prev)
      next.add(pipelineResult.requestId)
      return next
    })
    setAddedPlans((prev) => [newPlan, ...prev.filter((p) => p.requestId !== newPlan.requestId)])
    setAddedTasks((prev) => [...newTasks, ...prev])
    setSelectedPlanId(newPlan.id)
    setSelectedTaskId(null)
    setFallbackTask(null)
    setActiveTab("plans")
    setShowIntakeForm(false)
    updateWorkUrl({ tab: "plans", plan: newPlan.id, task: null })
  }

  const handleTaskUpdated = () => {
    clearFinishedRunAllTasks()
    router.refresh()
  }

  return (
    <div className="space-y-6">
      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
        <div
          role="tablist"
          aria-label={labels?.tabsAriaLabel ?? "Phân mục công việc"}
          className="flex max-w-full items-center gap-2 overflow-x-auto pb-1 sm:pb-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "requests"}
            onClick={() => selectTab("requests")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeTab === "requests"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            {labels?.draftsTab ?? "Bản nháp chờ lập plan"}
            <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
              {requests.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "plans"}
            onClick={() => selectTab("plans")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeTab === "plans"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            {labels?.plansTab ?? "Kế hoạch"}
            <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
              {plans.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "tasks"}
            onClick={() => selectTab("tasks")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeTab === "tasks"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            }`}
          >
            <ListTodo className="w-3.5 h-3.5" />
            {labels?.tasksTab ?? "Tác vụ"}
            <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
              {tasks.length}
            </span>
          </button>
        </div>

        {activeTab === "requests" && (
          <button
            type="button"
            onClick={() => setShowIntakeForm((prev) => !prev)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-xs font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            {showIntakeForm
              ? (labels?.closeForm ?? "Đóng form")
              : (labels?.newRequest ?? "Tạo yêu cầu mới")}
          </button>
        )}
      </div>

      {/* Tab 1: Requests View */}
      {activeTab === "requests" && (
        <div className="space-y-6">
          {showIntakeForm && (
            <IntakeForm
              locale={locale === "en" ? "en" : "vi"}
              projects={projects}
              onRequestCreated={handleRequestCreated}
              onPlanGenerated={handlePlanGenerated}
            />
          )}

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-xs">
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 mb-4">
              {labels?.draftsHeading ?? "Bản nháp chờ lập plan"}
            </h3>

            {requests.length > 0 ? (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {requests.map((req) => (
                  <div
                    key={req.id}
                    className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 px-3 rounded-lg transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                          {req.title}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded font-mono bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">
                          {req.state}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-500 line-clamp-2 mt-1">
                        {req.body}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          // real plan from the server, then refresh so the Plans tab shows it
                          fetch(`/api/ai-office/requests/${req.id}/plan`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: "{}",
                          })
                            .then((res) =>
                              res.ok
                                ? router.refresh()
                                : res
                                    .json()
                                    .then((j) =>
                                      window.alert(j.error ?? (labels?.generatePlanError ?? "Không lập được plan"))
                                    )
                            )
                            .catch((err) => window.alert(String(err)))
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        {labels?.generatePlanShort ?? "Lập plan"}
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-500 text-center py-8">
                {labels?.emptyRequests ??
                  'Chưa có yêu cầu nào. Nhấp vào "Tạo yêu cầu mới" ở trên để bắt đầu.'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Plans View */}
      {activeTab === "plans" && (
        <PlanViewer
          locale={locale === "en" ? "en" : "vi"}
          plans={plans}
          activePlanId={effectivePlanId}
          labels={labels?.planViewer}
          onSelectPlan={handleSelectPlan}
          onPlanApproved={() => {
            if (effectivePlanId) {
              updateWorkUrl({ tab: "plans", plan: effectivePlanId })
            }
            clearFinishedRunAllTasks()
            router.refresh()
          }}
          onSelectTask={(task) => {
            const taskItem = task as unknown as WorkTaskItem
            setSelectedTaskId(task.id)
            setFallbackTask(taskItem)
            setActiveTab("tasks")
            updateWorkUrl({ tab: "tasks", task: task.id })
          }}
        />
      )}

      {/* Tab 3: Tasks View */}
      {activeTab === "tasks" && (
        <div>
          {selectedTask ? (
            <TaskDetail
              key={selectedTask.id}
              task={selectedTask}
              locale={locale}
              onBack={() => {
                setSelectedTaskId(null)
                setFallbackTask(null)
                updateWorkUrl({ tab: "tasks", task: null })
              }}
              onTaskUpdated={handleTaskUpdated}
            />
          ) : (
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  {(labels?.tasksCount ?? "Tác vụ ({count})").replace("{count}", String(tasks.length))}
                </h3>
                <div className="flex flex-wrap items-center gap-3 max-w-full">
                  <label className="flex items-center gap-1.5 text-xs text-neutral-500">
                    <input
                      type="checkbox"
                      checked={showCancelled}
                      onChange={(e) => setShowCancelled(e.target.checked)}
                    />
                    {labels?.showCancelled ?? "Hiện task đã hủy"}
                  </label>
                  <select
                    value={taskPlanId}
                    onChange={(e) => setTaskPlanId(e.target.value)}
                    aria-label={labels?.filterByPlanAriaLabel ?? "Lọc theo plan"}
                    className="max-w-full text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-1.5 dark:[color-scheme:dark] [color-scheme:light]"
                  >
                    <option value="">{labels?.allPlans ?? "Tất cả plan"}</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.requestTitle ?? shortId(p.requestId)}
                        {typeof p.runCount === "number"
                          ? ` · ${(labels?.runCount ?? "{count} lần chạy").replace("{count}", String(p.runCount))}`
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {taskGroups.length > 0 ? (
                <div className="space-y-4">
                  {taskGroups.map((group) => {
                    const isCollapsed = toggledPlanGroups[group.id] ?? group.defaultCollapsed
                    return (
                      <div key={group.id} className="space-y-1">
                        <button
                          type="button"
                          aria-expanded={!isCollapsed}
                          onClick={() =>
                            setToggledPlanGroups((prev) => ({
                              ...prev,
                              [group.id]: !isCollapsed,
                            }))
                          }
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-left transition-colors"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {isCollapsed ? (
                              <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-neutral-500 shrink-0" />
                            )}
                            <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                              {group.title}
                            </span>
                          </span>
                          <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 shrink-0">
                            {(labels?.groupProgress ?? "{completed}/{total} xong")
                              .replace("{completed}", String(group.completed))
                              .replace("{total}", String(group.total))}
                          </span>
                        </button>

                        {!isCollapsed && (
                          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                            {group.tasks.map((task) => {
                              const rawDeps = task.dependencies ?? planTaskDepsById.get(task.id)
                              const depsForBlocked = rawDeps
                                ?.map((d) => d.dependsOnTask)
                                .filter((d): d is NonNullable<typeof d> => Boolean(d))
                                .map((d) => {
                                  const depPlanId =
                                    ("planId" in d && typeof d.planId === "string"
                                      ? d.planId
                                      : undefined) ?? taskPlanIdById.get(d.id)
                                  const isExternal = Boolean(
                                    depPlanId && task.planId && depPlanId !== task.planId
                                  )
                                  const planLabel = depPlanId
                                    ? planLabelByPlanId.get(depPlanId)
                                    : undefined
                                  return {
                                    key: d.key,
                                    state: d.state,
                                    ...("merged" in d && typeof d.merged === "boolean"
                                      ? { merged: d.merged }
                                      : {}),
                                    ...(planLabel ? { planLabel } : {}),
                                    ...(isExternal ? { isExternal: true } : {}),
                                  }
                                })
                              const blockedBy =
                                task.state === "COMPLETED" || task.state === "CANCELLED"
                                  ? []
                                  : formatBlockingDeps(depsForBlocked)

                              return (
                                <div
                                  key={task.id}
                                  onClick={() => handleSelectTask(task)}
                                  className="py-3.5 flex items-center justify-between gap-2 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 px-3 rounded-lg cursor-pointer transition-colors"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                                      {task.key}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100 break-words">
                                        {task.title}
                                      </p>
                                      {blockedBy.length > 0 && (
                                        <p className="text-[11px] text-amber-600 dark:text-amber-400">
                                          {(labels?.waitingFor ?? "Chờ {keys}").replace(
                                            "{keys}",
                                            blockedBy.join(", ")
                                          )}
                                        </p>
                                      )}
                                      <p className="text-[10px] text-neutral-500">
                                        {(labels?.rolePrefix ?? "Vai trò: {role}").replace(
                                          "{role}",
                                          task.assignedRole
                                        )}
                                        {" • "}
                                        {(task.runCount ?? 0) > 0
                                          ? `${(labels?.ranCount ?? "Đã chạy {count} lần").replace(
                                              "{count}",
                                              String(task.runCount)
                                            )}${
                                              task.lastFailedStage
                                                ? ` · ${(labels?.failedAtStage ?? "lỗi ở {stage}").replace(
                                                    "{stage}",
                                                    task.lastFailedStage
                                                  )}`
                                                : ""
                                            }`
                                          : (labels?.notRun ?? "Chưa chạy")}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <span
                                      className={`text-[10px] px-2 py-0.5 rounded font-medium ${
                                        task.state === "APPROVED"
                                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                          : task.state === "WAITING_APPROVAL"
                                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                          : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
                                      }`}
                                    >
                                      {formatTaskStateLabel(task.state, labels?.states)}
                                    </span>
                                    <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="text-xs text-neutral-500 text-center py-8">
                  {labels?.emptyTasks ?? "Chưa có tác vụ nào trong hệ thống."}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
