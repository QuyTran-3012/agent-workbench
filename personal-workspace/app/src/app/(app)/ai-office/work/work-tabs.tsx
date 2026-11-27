"use client"

import * as React from "react"
import { Layers, FileText, ListTodo, Plus, ArrowRight } from "lucide-react"
import { IntakeForm, type IntakePlanResult } from "@/components/ai-office/intake-form"
import { PlanViewer, type PlanData } from "@/components/ai-office/plan-viewer"
import { TaskDetail, type TaskDetailProps } from "@/components/ai-office/task-detail"
import { shortId } from "@/modules/ai-office/display-name"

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
}

export function WorkTabs({
  projects,
  initialRequests,
  initialPlans,
  initialTasks,
  initialTab = "requests",
}: WorkTabsProps) {
  const [activeTab, setActiveTab] = React.useState<"requests" | "plans" | "tasks">(initialTab)
  const [showIntakeForm, setShowIntakeForm] = React.useState(false)

  const selectTab = (nextTab: "requests" | "plans" | "tasks") => {
    setActiveTab(nextTab)
    setSelectedTask(null)
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href)
      url.searchParams.set("tab", nextTab)
      window.history.replaceState(null, "", url.toString())
    }
  }

  const [requests, setRequests] = React.useState(initialRequests)
  const [plans, setPlans] = React.useState(initialPlans)
  const [allTasks] = React.useState(initialTasks)
  const [taskPlanId, setTaskPlanId] = React.useState("")
  const [showCancelled, setShowCancelled] = React.useState(false)
  const tasks = allTasks.filter(
    (t) =>
      (showCancelled || t.state !== "CANCELLED") &&
      (!taskPlanId || (t as { planId?: string }).planId === taskPlanId)
  )

  const [selectedPlanId, setSelectedPlanId] = React.useState<string | undefined>(
    initialPlans[0]?.id
  )
  const [selectedTask, setSelectedTask] = React.useState<WorkTaskItem | null>(null)

  const handleRequestCreated = (newReq: WorkRequestItem) => {
    setRequests((prev) => [newReq, ...prev])
  }

  const handlePlanGenerated = (pipelineResult: IntakePlanResult) => {
    // Refresh plans list or add newly generated plan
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
      tasks: pipelineResult.createdTasks.map((t) => ({
        id: t.id,
        key: t.key,
        title: t.title,
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "WAITING_APPROVAL",
        version: 1,
      })),
    }

    setRequests((prev) => prev.filter((r) => r.id !== pipelineResult.requestId))
    setPlans((prev) => [newPlan, ...prev.filter((p) => p.requestId !== newPlan.requestId)])
    setSelectedPlanId(newPlan.id)
    setActiveTab("plans")
    setShowIntakeForm(false)
  }

  const handleTaskUpdated = () => {
    // Optionally refetch tasks or reload
    window.location.reload()
  }

  return (
    <div className="space-y-6">
      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
        <div
          role="tablist"
          aria-label="Phân mục công việc"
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
            Bản nháp chờ lập plan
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
            Kế hoạch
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
            Tác vụ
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
            {showIntakeForm ? "Đóng form" : "Tạo yêu cầu mới"}
          </button>
        )}
      </div>

      {/* Tab 1: Requests View */}
      {activeTab === "requests" && (
        <div className="space-y-6">
          {showIntakeForm && (
            <IntakeForm
              projects={projects}
              onRequestCreated={handleRequestCreated}
              onPlanGenerated={handlePlanGenerated}
            />
          )}

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-xs">
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 mb-4">
              Bản nháp chờ lập plan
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
                          // real plan from the server, then reload so the Plans tab shows it
                          fetch(`/api/ai-office/requests/${req.id}/plan`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: "{}",
                          })
                            .then((res) => (res.ok ? window.location.reload() : res.json().then((j) => window.alert(j.error ?? "Không lập được plan"))))
                            .catch((err) => window.alert(String(err)))
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        Lập plan
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-500 text-center py-8">
                Chưa có yêu cầu nào. Nhấp vào &quot;Tạo yêu cầu mới&quot; ở trên để bắt đầu.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Plans View */}
      {activeTab === "plans" && (
        <PlanViewer
          plans={plans}
          activePlanId={selectedPlanId}
          onPlanApproved={() => {
            window.location.reload()
          }}
          onSelectTask={(task) => {
            setSelectedTask(task as unknown as WorkTaskItem)
            setActiveTab("tasks")
          }}
        />
      )}

      {/* Tab 3: Tasks View */}
      {activeTab === "tasks" && (
        <div>
          {selectedTask ? (
            <TaskDetail
              task={selectedTask}
              onBack={() => setSelectedTask(null)}
              onTaskUpdated={handleTaskUpdated}
            />
          ) : (
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Tác vụ ({tasks.length})
                </h3>
                <div className="flex flex-wrap items-center gap-3 max-w-full">
                  <label className="flex items-center gap-1.5 text-xs text-neutral-500">
                    <input
                      type="checkbox"
                      checked={showCancelled}
                      onChange={(e) => setShowCancelled(e.target.checked)}
                    />
                    Hiện task đã hủy
                  </label>
                  <select
                    value={taskPlanId}
                    onChange={(e) => setTaskPlanId(e.target.value)}
                    aria-label="Lọc theo plan"
                    className="max-w-full text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-1.5 dark:[color-scheme:dark] [color-scheme:light]"
                  >
                    <option value="">Tất cả plan</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.requestTitle ?? shortId(p.requestId)}
                        {typeof p.runCount === "number" ? ` · ${p.runCount} lần chạy` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {tasks.length > 0 ? (
                <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {tasks.map((task) => (
                    <div
                      key={task.id}
                      onClick={() => setSelectedTask(task)}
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
                          <p className="text-[10px] text-neutral-500">
                            Vai trò: {task.assignedRole} •{" "}
                            {(task.runCount ?? 0) > 0
                              ? `Đã chạy ${task.runCount} lần${task.lastFailedStage ? ` · lỗi ở ${task.lastFailedStage}` : ""}`
                              : "Chưa chạy"}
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
                          {task.state}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-neutral-500 text-center py-8">
                  Chưa có tác vụ nào trong hệ thống.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
