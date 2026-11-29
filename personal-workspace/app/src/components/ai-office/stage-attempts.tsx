"use client"

import * as React from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type {
  AgentRunAttempt,
  StageAttemptsResult,
  StageSummary,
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
  copy?: string
  copied?: string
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

const MAX_VISIBLE_FILES = 8

function hasSummaryContent(summary: StageSummary | undefined): summary is StageSummary {
  if (!summary) return false
  return (
    summary.files.length > 0 ||
    summary.commands.length > 0 ||
    summary.tests.passed !== null ||
    summary.tests.failed !== null ||
    summary.failures.length > 0 ||
    Boolean(summary.verdict) ||
    summary.findings.length > 0
  )
}

function getVerdictBadgeClass(verdict: string): string {
  const v = verdict.toLowerCase()
  if (v === "approve" || v === "approved" || v === "pass" || v === "passed") {
    return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
  }
  if (v === "changes" || v === "reject" || v === "rejected" || v === "fail" || v === "failed") {
    return "bg-destructive/15 text-destructive border-destructive/30"
  }
  return "bg-muted text-muted-foreground border-border"
}

function getFileStatusClass(status: string): string {
  const s = status.toLowerCase()
  if (s === "added" || s === "created") {
    return "text-emerald-700 dark:text-emerald-400"
  }
  if (s === "deleted" || s === "removed") {
    return "text-destructive"
  }
  return "text-amber-700 dark:text-amber-400"
}

function AttemptResultSummary({
  attemptId,
  summary,
}: {
  attemptId: string
  summary?: StageSummary
}) {
  const [filesExpanded, setFilesExpanded] = React.useState(false)

  if (!hasSummaryContent(summary)) return null

  const failedCommands = summary.commands.filter((c) => c.exitCode !== 0)
  const passedCommands = summary.commands.filter((c) => c.exitCode === 0)
  const hasTestCounts = summary.tests.passed !== null || summary.tests.failed !== null
  const visibleFiles = filesExpanded
    ? summary.files
    : summary.files.slice(0, MAX_VISIBLE_FILES)
  const hiddenFilesCount = summary.files.length - visibleFiles.length

  return (
    <div
      data-testid={`attempt-summary-${attemptId}`}
      className="flex flex-col gap-1.5 rounded border border-border/70 bg-muted/30 p-2 text-[11px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold uppercase tracking-wider text-[10px] text-muted-foreground">
          Kết quả
        </span>
        {summary.verdict && (
          <span
            data-testid={`attempt-verdict-${attemptId}`}
            className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${getVerdictBadgeClass(summary.verdict)}`}
          >
            {summary.verdict}
          </span>
        )}
      </div>

      {/* Failures first */}
      {summary.failures.length > 0 && (
        <div data-testid={`attempt-failures-${attemptId}`} className="flex flex-col gap-0.5">
          {summary.failures.map((f, idx) => {
            const firstLine =
              f.message
                .split(/\r?\n/)
                .map((l) => l.trim())
                .find(Boolean) ?? ""
            const lineText = firstLine ? `${f.name}: ${firstLine}` : f.name
            return (
              <div
                key={idx}
                title={f.message ? `${f.name}\n${f.message}` : f.name}
                className="truncate text-destructive font-medium"
              >
                {lineText}
              </div>
            )
          })}
        </div>
      )}

      {/* Failed commands */}
      {failedCommands.length > 0 && (
        <div data-testid={`attempt-failed-commands-${attemptId}`} className="flex flex-col gap-0.5">
          {failedCommands.map((cmd, idx) => (
            <div key={idx} className="truncate font-mono text-[10px] text-destructive">
              {`✗ ${cmd.command} (exit ${cmd.exitCode})`}
            </div>
          ))}
        </div>
      )}

      {/* Tests & passing commands line */}
      {(hasTestCounts || passedCommands.length > 0) && (
        <div
          data-testid={`attempt-tests-commands-${attemptId}`}
          className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]"
        >
          {hasTestCounts && (
            <span className="font-medium">
              {summary.tests.passed !== null && (
                <span className="text-emerald-700 dark:text-emerald-400">
                  {`${summary.tests.passed} pass`}
                </span>
              )}
              {summary.tests.passed !== null && summary.tests.failed !== null && (
                <span className="text-muted-foreground"> · </span>
              )}
              {summary.tests.failed !== null && (
                <span
                  className={
                    summary.tests.failed > 0
                      ? "text-destructive font-semibold"
                      : "text-muted-foreground"
                  }
                >
                  {`${summary.tests.failed} fail`}
                </span>
              )}
            </span>
          )}
          {passedCommands.map((cmd, idx) => (
            <span
              key={idx}
              className="font-mono text-[10px] text-muted-foreground truncate max-w-full"
            >
              {`✓ ${cmd.command}`}
            </span>
          ))}
        </div>
      )}

      {/* Findings */}
      {summary.findings.length > 0 && (
        <ul data-testid={`attempt-findings-${attemptId}`} className="flex flex-col gap-1">
          {summary.findings.map((finding, idx) => (
            <li
              key={idx}
              className="rounded border border-border/50 bg-background/60 px-1.5 py-1"
            >
              {finding.file && (
                <div className="font-mono text-[10px] font-medium text-foreground break-all">
                  {finding.file}
                </div>
              )}
              <div className="text-foreground break-words">{finding.problem}</div>
              {finding.fix && (
                <div className="text-muted-foreground break-words">{`Sửa: ${finding.fix}`}</div>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Files */}
      {summary.files.length > 0 && (
        <div data-testid={`attempt-files-${attemptId}`} className="flex flex-col gap-0.5">
          {visibleFiles.map((file, idx) => (
            <div key={idx} className="flex items-baseline gap-1.5 min-w-0">
              <span
                className={`shrink-0 font-mono text-[10px] font-medium ${getFileStatusClass(file.status)}`}
              >
                {file.status}
              </span>
              <span className="font-mono text-[10px] text-foreground break-all">
                {file.path}
              </span>
            </div>
          ))}
          {summary.files.length > MAX_VISIBLE_FILES && (
            <button
              type="button"
              data-testid={`btn-expand-files-${attemptId}`}
              onClick={() => setFilesExpanded((v) => !v)}
              className="self-start text-[10px] font-medium text-primary hover:underline pt-0.5"
            >
              {filesExpanded ? "Thu gọn" : `+${hiddenFilesCount} file`}
            </button>
          )}
        </div>
      )}
    </div>
  )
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
          {[...data.attempts]
            .map((att, idx) => ({ att, fallbackNum: idx + 1 }))
            .sort(
              (a, b) =>
                new Date(b.att.startedAt).getTime() -
                new Date(a.att.startedAt).getTime()
            )
            .map(({ att: attempt, fallbackNum }) => {
              const attemptNumber = `#${attempt.attempt ?? fallbackNum}`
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

                {/* ErrorKind and Reason (wrapped, not truncated) */}
                {(attempt.errorKind || attempt.reason) && (
                  <div
                    data-testid={`attempt-error-${attempt.id}`}
                    className="text-[11px] text-destructive break-words whitespace-pre-wrap leading-tight"
                  >
                    {[attempt.errorKind, attempt.reason].filter(Boolean).join(": ")}
                  </div>
                )}

                {/* Compact Result Summary */}
                <AttemptResultSummary attemptId={attempt.id} summary={attempt.summary} />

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

                {/* Technical details (collapsed by default) */}
                <details
                  data-testid={`attempt-tech-details-${attempt.id}`}
                  className="pt-0.5 text-[11px] text-muted-foreground"
                >
                  <summary className="cursor-pointer select-none font-medium text-[10px] text-muted-foreground hover:text-foreground">
                    Chi tiết kỹ thuật
                  </summary>
                  <div className="flex flex-col gap-1 pt-1">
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
                  </div>
                </details>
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
