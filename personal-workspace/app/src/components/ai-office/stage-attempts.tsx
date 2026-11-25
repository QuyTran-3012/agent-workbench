"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type {
  AgentRunAttempt,
  StageAttemptsResult,
} from "@/modules/ai-office/agent-run-files"
import {
  AgentRunFileDialog,
  type AgentRunDialogKind,
} from "./agent-run-file-dialog"

export interface StageAttemptsLabels {
  title?: string
  empty?: string
  loading?: string
  error?: string
  model?: string
  modelUnknown?: string
  totals?: string
  inputBtn?: string
  outputBtn?: string
  logBtn?: string
  duration?: string
  tokens?: string
  cost?: string
  exitCode?: string
  errorKind?: string
  reason?: string
  truncatedNotice?: string
  skills?: string
  noSkills?: string
  prev?: string
  next?: string
  noLogs?: string
  timelineTab?: string
  dialogInputTitle?: string
  dialogOutputTitle?: string
  dialogLogTitle?: string
  dialogClose?: string
  events?: Record<string, string>
}

export interface StageAttemptsProps {
  contextId: string
  contextKind: "task" | "request"
  stage: string
  labels?: StageAttemptsLabels
  initialData?: StageAttemptsResult
}

export async function fetchStageAttempts(
  contextId: string,
  contextKind: "task" | "request",
  stage: string
): Promise<StageAttemptsResult> {
  const queryParam = contextKind === "task" ? "taskId" : "requestId"
  const res = await fetch(
    `/api/ai-office/agent-runs?${queryParam}=${encodeURIComponent(contextId)}&stage=${encodeURIComponent(stage)}`
  )
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || "Failed to load stage attempts")
  }
  const json = await res.json()
  return json.data
}

function formatDuration(ms: number | null): string {
  if (ms == null) return "-"
  const totalSec = Math.round(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  if (min === 0) return `${sec}s`
  return `${min}m ${sec}s`
}

function formatCost(cost: number | null): string {
  if (cost == null) return "-"
  return `$${cost.toFixed(4)}`
}

export function StageAttempts({
  contextId,
  contextKind,
  stage,
  labels = {},
  initialData,
}: StageAttemptsProps) {
  const [data, setData] = React.useState<StageAttemptsResult | null>(
    initialData ?? null
  )
  const [isLoading, setIsLoading] = React.useState(!initialData)
  // Which attempt is shown; null = the latest one.
  const [pageIndex, setPageIndex] = React.useState<number | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const [activeAttempt, setActiveAttempt] = React.useState<AgentRunAttempt | null>(
    null
  )
  const [dialogKind, setDialogKind] = React.useState<AgentRunDialogKind>("log")
  const [dialogOpen, setDialogOpen] = React.useState(false)

  React.useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      if (cancelled) return
      setIsLoading(true)
      setError(null)

      fetchStageAttempts(contextId, contextKind, stage)
        .then((res) => {
          if (!cancelled) {
            setData(res)
            setPageIndex(null)
            setIsLoading(false)
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err.message || labels.error || "Failed to load attempts")
            setIsLoading(false)
          }
        })
    }, 0)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [contextId, contextKind, stage, labels.error])

  const openDialog = (attempt: AgentRunAttempt, kind: AgentRunDialogKind) => {
    setActiveAttempt(attempt)
    setDialogKind(kind)
    setDialogOpen(true)
  }

  return (
    <div
      data-testid="stage-attempts"
      className="flex flex-col gap-2.5 border-t pt-2.5 text-xs text-foreground"
    >
      <div className="flex items-center justify-between font-semibold uppercase tracking-wider text-[10px] text-muted-foreground">
        <span>{labels.title ?? "Lịch sử lần chạy"}</span>
        {data && (
          <span data-testid="stage-attempts-count">
            {data.attempts.length}
          </span>
        )}
      </div>

      {isLoading && (
        <div
          data-testid="stage-attempts-loading"
          className="flex items-center gap-1.5 py-2 text-muted-foreground text-xs"
        >
          <Loader2 className="size-3.5 animate-spin" />
          <span>{labels.loading ?? "Đang tải..."}</span>
        </div>
      )}

      {error && (
        <div
          data-testid="stage-attempts-error"
          className="py-1 text-destructive text-xs"
        >
          {error}
        </div>
      )}

      {!isLoading && !error && data && data.attempts.length === 0 && (
        <div
          data-testid="stage-attempts-empty"
          className="py-1 text-muted-foreground text-xs"
        >
          {labels.empty ?? "Chưa có lần chạy nào"}
        </div>
      )}

      {!isLoading && !error && data && data.attempts.length > 0 && (
        <div className="flex flex-col gap-2">
          {(() => {
            const total = data.attempts.length
            const current = Math.min(Math.max(pageIndex ?? total - 1, 0), total - 1)
            return (
              <div className="flex items-center justify-between">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  aria-label={labels.prev ?? "Lần chạy trước"}
                  data-testid="attempt-prev"
                  disabled={current <= 0}
                  onClick={() => setPageIndex(current - 1)}
                  className="h-6 px-1.5"
                >
                  <ChevronLeft className="size-3.5" />
                </Button>
                <span data-testid="attempt-page" className="font-mono text-[11px] text-muted-foreground">
                  {current + 1}/{total}
                </span>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  aria-label={labels.next ?? "Lần chạy sau"}
                  data-testid="attempt-next"
                  disabled={current >= total - 1}
                  onClick={() => setPageIndex(current + 1)}
                  className="h-6 px-1.5"
                >
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            )
          })()}
          {[Math.min(Math.max(pageIndex ?? data.attempts.length - 1, 0), data.attempts.length - 1)].map((index) => {
            const attempt = data.attempts[index]
            const attemptNumber = `#${attempt.attempt ?? index + 1}`
            const tokensText = `${(attempt.inputTokens ?? 0).toLocaleString("en-US")} in / ${(attempt.outputTokens ?? 0).toLocaleString("en-US")} out / ${(attempt.cachedTokens ?? 0).toLocaleString("en-US")} cached`
            const costText = formatCost(attempt.costUsd)
            const durationText = formatDuration(attempt.durationMs)
            const exitText =
              attempt.exitCode != null ? `Exit ${attempt.exitCode}` : "-"

            return (
              <div
                key={attempt.id}
                data-testid={`attempt-row-${attempt.id}`}
                className="flex flex-col gap-1 rounded border bg-card/60 p-2"
              >
                {/* Row Header */}
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-1.5 font-medium">
                    <span className="font-semibold text-foreground">
                      {attemptNumber}
                    </span>
                    <span className="text-muted-foreground font-mono">
                      {attempt.cli}
                    </span>
                    <span className="capitalize text-muted-foreground">
                      {attempt.status}
                    </span>
                  </div>
                  <span className="font-mono text-muted-foreground">
                    {durationText}
                  </span>
                </div>

                <div
                  data-testid={`attempt-model-${attempt.id}`}
                  className="text-[11px] text-muted-foreground break-words"
                >
                  <span className="font-medium">{labels.model ?? "Model"}: </span>
                  {attempt.model ? `${attempt.model}${attempt.effort ? ` · ${attempt.effort}` : ""}` : (labels.modelUnknown ?? "không rõ")}
                </div>

                <div
                  data-testid={`attempt-skills-${attempt.id}`}
                  className="text-[11px] text-muted-foreground break-words"
                >
                  <span className="font-medium">{labels.skills ?? "Skill"}: </span>
                  {attempt.skills.length > 0
                    ? attempt.skills.join(", ")
                    : (labels.noSkills ?? "chưa ghi nhận")}
                </div>

                {/* Tokens and Cost */}
                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground">
                  <span className="font-mono">{tokensText}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-foreground">{costText}</span>
                    <span className="font-mono text-[10px]">{exitText}</span>
                  </div>
                </div>

                {/* ErrorKind and Reason (wrapped, not truncated) */}
                {(attempt.errorKind || attempt.reason) && (
                  <div
                    data-testid={`attempt-error-${attempt.id}`}
                    className="text-[11px] text-destructive break-words whitespace-pre-wrap leading-tight"
                  >
                    {[attempt.errorKind, attempt.reason].filter(Boolean).join(": ")}
                  </div>
                )}

                {/* Row Action Buttons */}
                <div className="flex items-center gap-1.5 pt-1">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={!attempt.files.prompt}
                    data-testid={`btn-input-${attempt.id}`}
                    onClick={() => openDialog(attempt, "input")}
                    className="h-6 px-2 text-[10px]"
                  >
                    {labels.inputBtn ?? "Input"}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={attempt.files.outputs.length === 0}
                    data-testid={`btn-output-${attempt.id}`}
                    onClick={() => openDialog(attempt, "output")}
                    className="h-6 px-2 text-[10px]"
                  >
                    {labels.outputBtn ?? "Output"}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    data-testid={`btn-log-${attempt.id}`}
                    onClick={() => openDialog(attempt, "log")}
                    className="h-6 px-2 text-[10px]"
                  >
                    {labels.logBtn ?? "Log"}
                  </Button>
                </div>
              </div>
            )
          })}

          {/* Totals Row */}
          <div
            data-testid="stage-attempts-totals"
            className="flex flex-col gap-0.5 rounded border border-border/80 bg-muted/40 p-2 text-[11px]"
          >
            <div className="flex items-center justify-between font-semibold">
              <span>{labels.totals ?? "Tổng cộng"}</span>
              <span>{`${data.totals.runs} lần chạy`}</span>
            </div>
            <div className="flex items-center justify-between text-muted-foreground font-mono">
              <span>{`${data.totals.inputTokens.toLocaleString("en-US")} in / ${data.totals.outputTokens.toLocaleString("en-US")} out / ${data.totals.cachedTokens.toLocaleString("en-US")} cached`}</span>
              <span className="font-medium text-foreground">
                {data.totals.costUsd !== null ? formatCost(data.totals.costUsd) : "-"}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* File Dialog */}
      <AgentRunFileDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        attempt={activeAttempt}
        initialKind={dialogKind}
        labels={labels}
      />
    </div>
  )
}
