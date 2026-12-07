"use client"

import * as React from "react"
import {
  Ban,
  CheckCircle2,
  Circle,
  Loader2,
  OctagonX,
  PauseCircle,
  type LucideIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import type {
  AgentRunAttempt,
  StageAttemptsResult,
  StageSummary,
} from "@/modules/ai-office/agent-run-files"
import type { StageSummaryFile } from "@/modules/ai-office/stage-summary"
import {
  AgentRunFileDialog,
  type AgentRunDialogKind,
} from "./agent-run-file-dialog"
import { fetchStageAttempts, type StageAttemptsLabels } from "./stage-attempts"

const MAX_FILES_PER_GROUP = 6
const MAX_DIR_CHARS = 34

export interface StageHistoryLabels extends StageAttemptsLabels {
  historyTitle?: string
  attemptLine?: string
  runsCount?: string
  filterAriaLabel?: string
  filterAll?: string
  filterFailed?: string
  testResultsTitle?: string
  changedFilesTitle?: string
  fileCount?: string
  fileAdded?: string
  fileModified?: string
  fileDeleted?: string
  expandMoreFiles?: string
  collapseFiles?: string
  reviewTitle?: string
  verdictPass?: string
  verdictChanges?: string
  techDetails?: string
  effort?: string
  statuses?: Partial<Record<"success" | "failed" | "cancelled" | "running" | "paused", string>>
}

export interface StageHistoryProps {
  contextId: string
  contextKind: "task" | "request"
  stage: string
  stageLabel: string
  labels?: StageHistoryLabels
  initialData?: StageAttemptsResult
  onLatestAttempt?: (attempt: AgentRunAttempt | null) => void
}

type AttemptStatusKind =
  | "success"
  | "failed"
  | "cancelled"
  | "running"
  | "paused"
  | "unknown"

interface AttemptStatusStyle {
  kind: AttemptStatusKind
  label: string
  icon: LucideIcon
  iconAnim?: string
  chipClass: string
  borderClass: string
}

const ATTEMPT_STATUS_MAP: Record<AttemptStatusKind, Omit<AttemptStatusStyle, "label">> = {
  success: {
    kind: "success",
    icon: CheckCircle2,
    chipClass:
      "border-emerald-600/30 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-400",
    borderClass: "border-l-emerald-600 dark:border-l-emerald-400",
  },
  failed: {
    kind: "failed",
    icon: OctagonX,
    chipClass:
      "border-red-600/30 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-400",
    borderClass: "border-l-red-600 dark:border-l-red-400",
  },
  cancelled: {
    kind: "cancelled",
    icon: Ban,
    chipClass: "border-border bg-muted text-muted-foreground",
    borderClass: "border-l-slate-400 dark:border-l-slate-500",
  },
  running: {
    kind: "running",
    icon: Loader2,
    iconAnim: "animate-spin motion-reduce:animate-none",
    chipClass:
      "border-teal-600/30 bg-teal-50 text-teal-800 dark:border-teal-500/30 dark:bg-teal-950/50 dark:text-teal-300",
    borderClass: "border-l-teal-600 dark:border-l-teal-400",
  },
  paused: {
    kind: "paused",
    icon: PauseCircle,
    chipClass:
      "border-amber-600/30 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-300",
    borderClass: "border-l-amber-600 dark:border-l-amber-400",
  },
  unknown: {
    kind: "unknown",
    icon: Circle,
    chipClass: "border-border bg-muted text-muted-foreground",
    borderClass: "border-l-border",
  },
}

/** Resolve the semantic status label and styles for an agent run attempt. */
export function resolveAttemptStatus(
  status: string,
  statusLabels?: StageHistoryLabels["statuses"]
): AttemptStatusStyle {
  const s = status.toLowerCase()
  if (s === "succeeded" || s === "completed") {
    return { ...ATTEMPT_STATUS_MAP.success, label: statusLabels?.success ?? "Thành công" }
  }
  if (s === "failed" || s === "timed_out") {
    return { ...ATTEMPT_STATUS_MAP.failed, label: statusLabels?.failed ?? "Lỗi" }
  }
  if (s === "cancelled" || s === "canceled") {
    return { ...ATTEMPT_STATUS_MAP.cancelled, label: statusLabels?.cancelled ?? "Đã hủy" }
  }
  if (s === "running") {
    return { ...ATTEMPT_STATUS_MAP.running, label: statusLabels?.running ?? "Đang chạy" }
  }
  if (s === "paused") {
    return { ...ATTEMPT_STATUS_MAP.paused, label: statusLabels?.paused ?? "Đã tạm dừng" }
  }
  return { ...ATTEMPT_STATUS_MAP.unknown, label: status }
}

/** Format milliseconds into a compact human-readable duration (e.g. "54s", "2m 14s"). */
export function formatDuration(ms: number | null): string {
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

/** Sort attempts newest-first while preserving a deterministic 1-based fallback number. */
export function sortAttemptsNewestFirst(
  attempts: AgentRunAttempt[]
): Array<{ attempt: AgentRunAttempt; displayNumber: number }> {
  return [...attempts]
    .map((attempt, idx) => ({
      attempt,
      fallbackNum: idx + 1,
      ts: Date.parse(attempt.startedAt),
    }))
    .sort((a, b) => {
      const timeDiff =
        (Number.isNaN(b.ts) ? 0 : b.ts) - (Number.isNaN(a.ts) ? 0 : a.ts)
      if (timeDiff !== 0) return timeDiff
      return b.fallbackNum - a.fallbackNum
    })
    .map(({ attempt, fallbackNum }) => ({
      attempt,
      displayNumber: attempt.attempt ?? fallbackNum,
    }))
}

/** Format the single-line summary used in the compact Stage details panel. */
export function formatLatestAttemptLine(
  attempt: AgentRunAttempt,
  fallbackNumber = 1,
  labels?: StageHistoryLabels
): string {
  const num = attempt.attempt ?? fallbackNumber
  const { label } = resolveAttemptStatus(attempt.status, labels?.statuses)
  const prefix = (labels?.attemptLine ?? "Lần chạy #{num}").replace("{num}", String(num))
  if (attempt.durationMs != null) {
    return `${prefix} · ${label} · ${formatDuration(attempt.durationMs)}`
  }
  return `${prefix} · ${label}`
}

/** Truncate the middle of a long directory path so prefix and leaf remain visible. */
export function middleTruncate(value: string, maxLen = MAX_DIR_CHARS): string {
  if (value.length <= maxLen) return value
  const keepLeft = Math.floor((maxLen - 1) / 2)
  const keepRight = maxLen - 1 - keepLeft
  return `${value.slice(0, keepLeft)}…${value.slice(value.length - keepRight)}`
}

function splitFilePath(filePath: string): { fileName: string; directory: string } {
  const normalized = filePath.replace(/\\/g, "/")
  const lastSlash = normalized.lastIndexOf("/")
  if (lastSlash < 0) {
    return { fileName: normalized, directory: "" }
  }
  return {
    fileName: normalized.slice(lastSlash + 1),
    directory: normalized.slice(0, lastSlash),
  }
}

type FileGroupKey = "added" | "modified" | "deleted"

const FILE_GROUPS: Array<{
  key: FileGroupKey
  label: string
  badgeClass: string
}> = [
  {
    key: "added",
    label: "Thêm",
    badgeClass:
      "border-emerald-600/25 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-400",
  },
  {
    key: "modified",
    label: "Sửa",
    badgeClass:
      "border-amber-600/25 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300",
  },
  {
    key: "deleted",
    label: "Xóa",
    badgeClass:
      "border-red-600/25 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-400",
  },
]

function resolveFileGroup(status: string): FileGroupKey {
  const s = status.toLowerCase()
  if (s === "added" || s === "created") return "added"
  if (s === "deleted" || s === "removed") return "deleted"
  return "modified"
}

function resolveVerdictMeta(
  verdict: string,
  labels?: StageHistoryLabels
): { label: string; badgeClass: string } {
  const v = verdict.toLowerCase()
  if (v === "approve" || v === "approved" || v === "pass" || v === "passed") {
    return {
      label: labels?.verdictPass ?? "Đạt",
      badgeClass:
        "border-emerald-600/30 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-400",
    }
  }
  if (
    v === "changes" ||
    v === "reject" ||
    v === "rejected" ||
    v === "fail" ||
    v === "failed"
  ) {
    return {
      label: labels?.verdictChanges ?? "Cần sửa",
      badgeClass:
        "border-red-600/30 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-400",
    }
  }
  return {
    label: verdict,
    badgeClass: "border-border bg-muted text-muted-foreground",
  }
}

function formatTestCountLabel(passed: number | null, failed: number | null): string {
  if (passed !== null && failed !== null) {
    return `${passed} pass · ${failed} fail`
  }
  if (passed !== null) return `${passed} pass`
  if (failed !== null) return `${failed} fail`
  return ""
}

function TestResultsSection({
  attemptId,
  summary,
  labels,
}: {
  attemptId: string
  summary: StageSummary
  labels: StageHistoryLabels
}) {
  const hasTestCounts = summary.tests.passed !== null || summary.tests.failed !== null
  const hasContent =
    hasTestCounts || summary.failures.length > 0 || summary.commands.length > 0
  if (!hasContent) return null

  const passed = summary.tests.passed ?? 0
  const failed = summary.tests.failed ?? 0
  const total = passed + failed
  const passPct = total > 0 ? Math.round((passed / total) * 1000) / 10 : 0
  const failPct = total > 0 ? Math.max(0, Math.round((100 - passPct) * 10) / 10) : 0
  const countLabel = formatTestCountLabel(summary.tests.passed, summary.tests.failed)

  return (
    <section
      data-testid={`history-tests-${attemptId}`}
      className="flex min-w-0 flex-col gap-2 rounded-md border border-border/70 bg-muted/25 p-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {labels.testResultsTitle ?? "Kết quả kiểm tra"}
        </h4>
        {hasTestCounts && (
          <span
            data-testid={`history-tests-counts-${attemptId}`}
            className="text-xs font-medium tabular-nums"
          >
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
                    ? "font-semibold text-red-700 dark:text-red-400"
                    : "text-muted-foreground"
                }
              >
                {`${summary.tests.failed} fail`}
              </span>
            )}
          </span>
        )}
      </div>

      {hasTestCounts && total > 0 && (
        <div
          role="img"
          aria-label={countLabel}
          data-testid={`history-tests-bar-${attemptId}`}
          className="flex h-2 w-full overflow-hidden rounded-full bg-muted"
        >
          {passPct > 0 && (
            <div
              className="h-full bg-emerald-600 dark:bg-emerald-500"
              style={{ width: `${passPct}%` }}
            />
          )}
          {failPct > 0 && (
            <div
              className="h-full bg-red-600 dark:bg-red-500"
              style={{ width: `${failPct}%` }}
            />
          )}
        </div>
      )}

      {summary.failures.length > 0 && (
        <ul
          data-testid={`history-failures-${attemptId}`}
          className="flex min-w-0 flex-col gap-1"
        >
          {summary.failures.map((failure, idx) => {
            const firstLine =
              failure.message
                .split(/\r?\n/)
                .map((line) => line.trim())
                .find(Boolean) ?? ""
            return (
              <li
                key={`${failure.name}-${idx}`}
                title={failure.message ? `${failure.name}\n${failure.message}` : failure.name}
                className="min-w-0 rounded border border-red-600/20 bg-red-50/75 px-2 py-1 text-xs dark:border-red-500/30 dark:bg-red-950/30"
              >
                <div className="font-mono font-medium text-red-700 dark:text-red-400 [overflow-wrap:anywhere]">
                  {failure.name}
                </div>
                {firstLine && (
                  <div className="mt-0.5 text-red-700 dark:text-red-300 [overflow-wrap:anywhere]">
                    {firstLine}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {summary.commands.length > 0 && (
        <div
          data-testid={`history-commands-${attemptId}`}
          className="flex min-w-0 flex-wrap gap-1.5"
        >
          {summary.commands.map((cmd, idx) => {
            const ok = cmd.exitCode === 0
            return (
              <span
                key={`${cmd.command}-${idx}`}
                title={`${cmd.command} (exit ${cmd.exitCode})`}
                className={`inline-flex max-w-full items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] ${
                  ok
                    ? "border-emerald-600/25 bg-emerald-50/75 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/35 dark:text-emerald-400"
                    : "border-red-600/30 bg-red-50/80 text-red-700 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-400"
                }`}
              >
                <span aria-hidden="true" className="shrink-0">
                  {ok ? "✓" : "✗"}
                </span>
                <span className="truncate">{cmd.command}</span>
                <span className="shrink-0 opacity-85">{`(exit ${cmd.exitCode})`}</span>
              </span>
            )
          })}
        </div>
      )}
    </section>
  )
}

function ChangedFilesSection({
  attemptId,
  files,
  labels,
}: {
  attemptId: string
  files: StageSummaryFile[]
  labels: StageHistoryLabels
}) {
  const [expandedGroups, setExpandedGroups] = React.useState<Record<string, boolean>>({})

  if (files.length === 0) return null

  const grouped: Record<FileGroupKey, StageSummaryFile[]> = {
    added: [],
    modified: [],
    deleted: [],
  }
  for (const file of files) {
    grouped[resolveFileGroup(file.status)].push(file)
  }

  const groupLabels: Record<FileGroupKey, string> = {
    added: labels.fileAdded ?? "Thêm",
    modified: labels.fileModified ?? "Sửa",
    deleted: labels.fileDeleted ?? "Xóa",
  }

  return (
    <section
      data-testid={`history-files-${attemptId}`}
      className="flex min-w-0 flex-col gap-2 rounded-md border border-border/70 bg-muted/25 p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {labels.changedFilesTitle ?? "File đã sửa"}
        </h4>
        <span className="text-xs text-muted-foreground tabular-nums">
          {(labels.fileCount ?? "{count} file").replace("{count}", String(files.length))}
        </span>
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        {FILE_GROUPS.map((group) => {
          const groupFiles = grouped[group.key]
          if (groupFiles.length === 0) return null
          const isExpanded = Boolean(expandedGroups[group.key])
          const visibleFiles = isExpanded
            ? groupFiles
            : groupFiles.slice(0, MAX_FILES_PER_GROUP)
          const hiddenCount = groupFiles.length - visibleFiles.length

          return (
            <div
              key={group.key}
              data-testid={`history-files-group-${attemptId}-${group.key}`}
              className="flex min-w-0 flex-col gap-1"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium ${group.badgeClass}`}
                >
                  {`${groupLabels[group.key]} (${groupFiles.length})`}
                </span>
              </div>
              <ul className="flex min-w-0 flex-col gap-1 pl-1">
                {visibleFiles.map((file, idx) => {
                  const { fileName, directory } = splitFilePath(file.path)
                  const displayDir = directory ? middleTruncate(directory) : ""
                  return (
                    <li
                      key={`${file.path}-${idx}`}
                      title={file.path}
                      className="flex min-w-0 items-baseline gap-1.5 text-xs"
                    >
                      <span className="max-w-full shrink-0 truncate font-mono font-semibold text-foreground">
                        {fileName}
                      </span>
                      {displayDir && (
                        <span className="min-w-0 truncate font-mono text-[11px] text-muted-foreground">
                          {displayDir}
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
              {groupFiles.length > MAX_FILES_PER_GROUP && (
                <button
                  type="button"
                  data-testid={`btn-expand-files-${attemptId}-${group.key}`}
                  onClick={() =>
                    setExpandedGroups((prev) => ({
                      ...prev,
                      [group.key]: !prev[group.key],
                    }))
                  }
                  className="self-start rounded px-1 py-0.5 text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {isExpanded
                    ? (labels.collapseFiles ?? "Thu gọn")
                    : (labels.expandMoreFiles ?? "+{count} file").replace("{count}", String(hiddenCount))}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function ReviewSection({
  attemptId,
  summary,
  labels,
}: {
  attemptId: string
  summary: StageSummary
  labels: StageHistoryLabels
}) {
  if (!summary.verdict && summary.findings.length === 0) return null

  const verdictMeta = summary.verdict ? resolveVerdictMeta(summary.verdict, labels) : null

  return (
    <section
      data-testid={`history-review-${attemptId}`}
      className="flex min-w-0 flex-col gap-2 rounded-md border border-border/70 bg-muted/25 p-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {labels.reviewTitle ?? "Nhận xét"}
        </h4>
        {verdictMeta && (
          <span
            data-testid={`history-verdict-${attemptId}`}
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${verdictMeta.badgeClass}`}
          >
            {verdictMeta.label}
          </span>
        )}
      </div>

      {summary.findings.length > 0 && (
        <ul
          data-testid={`history-findings-${attemptId}`}
          className="flex min-w-0 flex-col gap-1.5"
        >
          {summary.findings.map((finding, idx) => (
            <li
              key={idx}
              className="flex min-w-0 flex-col gap-1 rounded border border-border/60 bg-background/70 p-2 text-xs"
            >
              {finding.file && (
                <div className="flex min-w-0 items-baseline gap-1.5">
                  <span className="shrink-0 font-semibold text-muted-foreground">
                    File:
                  </span>
                  <span
                    title={finding.file}
                    className="min-w-0 font-mono text-foreground [overflow-wrap:anywhere]"
                  >
                    {finding.file}
                  </span>
                </div>
              )}
              <div className="flex min-w-0 items-baseline gap-1.5">
                <span className="shrink-0 font-semibold text-muted-foreground">
                  Problem:
                </span>
                <span className="min-w-0 text-foreground [overflow-wrap:anywhere]">
                  {finding.problem}
                </span>
              </div>
              {finding.fix && (
                <div className="flex min-w-0 items-baseline gap-1.5">
                  <span className="shrink-0 font-semibold text-muted-foreground">
                    Fix:
                  </span>
                  <span className="min-w-0 text-muted-foreground [overflow-wrap:anywhere]">
                    {finding.fix}
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function AttemptCard({
  attempt,
  displayNumber,
  isLatest,
  labels,
  onOpenDialog,
}: {
  attempt: AgentRunAttempt
  displayNumber: number
  isLatest: boolean
  labels: StageHistoryLabels
  onOpenDialog: (attempt: AgentRunAttempt, kind: AgentRunDialogKind) => void
}) {
  const statusMeta = resolveAttemptStatus(attempt.status, labels.statuses)
  const StatusIcon = statusMeta.icon
  const summary = attempt.summary
  const hasTokens = attempt.inputTokens !== null || attempt.outputTokens !== null
  const tokensShort = hasTokens
    ? `${(attempt.inputTokens ?? 0).toLocaleString("en-US")} in / ${(attempt.outputTokens ?? 0).toLocaleString("en-US")} out`
    : null
  const tokensSplit = `${(attempt.inputTokens ?? 0).toLocaleString("en-US")} in / ${(attempt.outputTokens ?? 0).toLocaleString("en-US")} out / ${(attempt.cachedTokens ?? 0).toLocaleString("en-US")} cached`

  return (
    <article
      data-testid={`stage-history-card-${attempt.id}`}
      className={`flex min-w-0 flex-col gap-3 rounded-lg border border-l-4 bg-card p-3.5 shadow-xs ${statusMeta.borderClass} ${isLatest ? "xl:col-span-2" : ""}`}
    >
      {/* Card Header */}
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="font-mono text-sm font-bold text-foreground tabular-nums">
            {`#${displayNumber}`}
          </span>
          <span
            data-testid={`history-status-${attempt.id}`}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${statusMeta.chipClass}`}
          >
            <StatusIcon
              className={`size-3.5 shrink-0 ${statusMeta.iconAnim ?? ""}`.trim()}
              aria-hidden="true"
            />
            <span>{statusMeta.label}</span>
          </span>
          <span className="rounded border bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
            {attempt.cli}
          </span>
          {attempt.model && (
            <span
              title={attempt.model}
              className="max-w-full truncate rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
            >
              {attempt.model}
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground tabular-nums sm:ml-auto">
          <span className="font-mono">{formatDuration(attempt.durationMs)}</span>
          {tokensShort && <span className="font-mono">{tokensShort}</span>}
          {attempt.costUsd !== null && (
            <span className="font-mono font-semibold text-foreground">
              {formatCost(attempt.costUsd)}
            </span>
          )}
        </div>
      </header>

      {/* Error banner when errorKind / reason present */}
      {(attempt.errorKind || attempt.reason) && (
        <div
          data-testid={`history-error-${attempt.id}`}
          className="min-w-0 rounded border border-red-600/25 bg-red-50/75 px-2.5 py-1.5 text-xs text-red-700 whitespace-pre-wrap [overflow-wrap:anywhere] dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-400"
        >
          {[attempt.errorKind, attempt.reason].filter(Boolean).join(": ")}
        </div>
      )}

      {/* Card Body: 3 collapsible-when-empty sections */}
      {summary && (
        <div className="flex min-w-0 flex-col gap-2.5">
          <TestResultsSection attemptId={attempt.id} summary={summary} labels={labels} />
          <ChangedFilesSection attemptId={attempt.id} files={summary.files} labels={labels} />
          <ReviewSection attemptId={attempt.id} summary={summary} labels={labels} />
        </div>
      )}

      {/* Card Footer */}
      <footer className="mt-auto flex min-w-0 flex-col gap-2 border-t pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={!attempt.files.prompt}
            data-testid={`btn-input-${attempt.id}`}
            onClick={() => onOpenDialog(attempt, "input")}
            className="h-7 px-2.5 text-xs"
          >
            {labels.inputBtn ?? "Input"}
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={attempt.files.outputs.length === 0}
            data-testid={`btn-output-${attempt.id}`}
            onClick={() => onOpenDialog(attempt, "output")}
            className="h-7 px-2.5 text-xs"
          >
            {labels.outputBtn ?? "Output"}
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            data-testid={`btn-log-${attempt.id}`}
            onClick={() => onOpenDialog(attempt, "log")}
            className="h-7 px-2.5 text-xs"
          >
            {labels.logBtn ?? "Log"}
          </Button>
        </div>

        <details
          data-testid={`attempt-tech-details-${attempt.id}`}
          className="min-w-0 text-xs text-muted-foreground"
        >
          <summary className="cursor-pointer select-none rounded font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            {labels.techDetails ?? "Chi tiết kỹ thuật"}
          </summary>
          <dl className="mt-2 grid min-w-0 grid-cols-1 gap-x-4 gap-y-1.5 rounded bg-muted/35 p-2.5 text-xs sm:grid-cols-2">
            <div className="flex min-w-0 gap-1.5">
              <dt className="shrink-0 font-medium text-muted-foreground">{`${labels.model ?? "Model"}:`}</dt>
              <dd
                data-testid={`attempt-model-${attempt.id}`}
                className="min-w-0 font-mono text-foreground [overflow-wrap:anywhere]"
              >
                {attempt.model ?? (labels.modelUnknown ?? "không rõ")}
              </dd>
            </div>
            <div className="flex min-w-0 gap-1.5">
              <dt className="shrink-0 font-medium text-muted-foreground">{`${labels.effort ?? "Effort"}:`}</dt>
              <dd className="min-w-0 font-mono text-foreground">
                {attempt.effort ?? "-"}
              </dd>
            </div>
            <div className="flex min-w-0 gap-1.5 sm:col-span-2">
              <dt className="shrink-0 font-medium text-muted-foreground">{`${labels.skills ?? "Skill"}:`}</dt>
              <dd
                data-testid={`attempt-skills-${attempt.id}`}
                className="min-w-0 text-foreground [overflow-wrap:anywhere]"
              >
                {attempt.skills.length > 0
                  ? attempt.skills.join(", ")
                  : (labels.noSkills ?? "chưa ghi nhận")}
              </dd>
            </div>
            <div className="flex min-w-0 gap-1.5 sm:col-span-2">
              <dt className="shrink-0 font-medium text-muted-foreground">{`${labels.tokens ?? "Token"}:`}</dt>
              <dd className="min-w-0 font-mono text-foreground [overflow-wrap:anywhere]">
                {tokensSplit}
              </dd>
            </div>
            <div className="flex min-w-0 gap-1.5">
              <dt className="shrink-0 font-medium text-muted-foreground">{`${labels.exitCode ?? "Mã thoát"}:`}</dt>
              <dd className="min-w-0 font-mono text-foreground">
                {attempt.exitCode != null ? String(attempt.exitCode) : "-"}
              </dd>
            </div>
            <div className="flex min-w-0 gap-1.5">
              <dt className="shrink-0 font-medium text-muted-foreground">{`${labels.errorKind ?? "Loại lỗi"}:`}</dt>
              <dd className="min-w-0 font-mono text-foreground [overflow-wrap:anywhere]">
                {attempt.errorKind ?? "-"}
              </dd>
            </div>
            <div className="flex min-w-0 gap-1.5 sm:col-span-2">
              <dt className="shrink-0 font-medium text-muted-foreground">{`${labels.reason ?? "Lý do"}:`}</dt>
              <dd className="min-w-0 text-foreground whitespace-pre-wrap [overflow-wrap:anywhere]">
                {attempt.reason ?? "-"}
              </dd>
            </div>
          </dl>
        </details>
      </footer>
    </article>
  )
}

/**
 * Full-width "Lịch sử chạy" section displaying attempts for the selected stage.
 */
export function StageHistory({
  contextId,
  contextKind,
  stage,
  stageLabel,
  labels = {},
  initialData,
  onLatestAttempt,
}: StageHistoryProps) {
  const [data, setData] = React.useState<StageAttemptsResult | null>(
    initialData ?? null
  )
  const [isLoading, setIsLoading] = React.useState(!initialData)
  const [error, setError] = React.useState<string | null>(null)
  const [filter, setFilter] = React.useState<"all" | "failed">("all")

  const [activeAttempt, setActiveAttempt] = React.useState<AgentRunAttempt | null>(
    null
  )
  const [dialogKind, setDialogKind] = React.useState<AgentRunDialogKind>("log")
  const [dialogOpen, setDialogOpen] = React.useState(false)

  const onLatestRef = React.useRef(onLatestAttempt)
  React.useEffect(() => {
    onLatestRef.current = onLatestAttempt
  }, [onLatestAttempt])

  React.useEffect(() => {
    if (initialData) {
      const first = sortAttemptsNewestFirst(initialData.attempts)[0]
      onLatestRef.current?.(
        first ? { ...first.attempt, attempt: first.displayNumber } : null
      )
      return
    }

    let cancelled = false
    const timer = setTimeout(() => {
      if (cancelled) return
      setIsLoading(true)
      setError(null)
      setFilter("all")

      fetchStageAttempts(contextId, contextKind, stage)
        .then((res) => {
          if (!cancelled) {
            setData(res)
            setIsLoading(false)
            const sorted = sortAttemptsNewestFirst(res.attempts)
            onLatestRef.current?.(sorted[0]?.attempt ?? null)
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err.message || labels.error || "Không thể tải lịch sử chạy")
            setIsLoading(false)
            onLatestRef.current?.(null)
          }
        })
    }, 0)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [contextId, contextKind, stage, initialData, labels.error])

  const openDialog = (attempt: AgentRunAttempt, kind: AgentRunDialogKind) => {
    setActiveAttempt(attempt)
    setDialogKind(kind)
    setDialogOpen(true)
  }

  const sortedAttempts = React.useMemo(
    () => (data ? sortAttemptsNewestFirst(data.attempts) : []),
    [data]
  )

  const failedCount = React.useMemo(
    () =>
      sortedAttempts.filter(
        ({ attempt }) => resolveAttemptStatus(attempt.status).kind === "failed"
      ).length,
    [sortedAttempts]
  )

  const visibleAttempts = React.useMemo(() => {
    if (filter === "failed" && failedCount > 0) {
      return sortedAttempts.filter(
        ({ attempt }) => resolveAttemptStatus(attempt.status).kind === "failed"
      )
    }
    return sortedAttempts
  }, [filter, failedCount, sortedAttempts])

  const latestAttemptId = sortedAttempts[0]?.attempt.id
  const historyHeading = (labels.historyTitle ?? "Lịch sử chạy · {stage}").replace(
    "{stage}",
    stageLabel
  )

  return (
    <section
      aria-label={historyHeading}
      data-testid="stage-history"
      className="flex min-w-0 w-full flex-col gap-3 rounded-lg border bg-card/40 p-3 sm:p-4"
    >
      {/* Header */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b pb-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
            {historyHeading}
          </h2>
          {data && (
            <span
              data-testid="stage-history-count"
              className="inline-flex items-center rounded-full border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums"
            >
              {data.attempts.length}
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:ml-auto">
          {!isLoading && !error && failedCount > 0 && (
            <div
              role="group"
              aria-label={labels.filterAriaLabel ?? "Lọc lần chạy"}
              className="inline-flex items-center rounded-md border bg-background p-0.5"
            >
              <button
                type="button"
                data-testid="stage-history-filter-all"
                aria-pressed={filter === "all"}
                onClick={() => setFilter("all")}
                className={`rounded px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                  filter === "all"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {labels.filterAll ?? "Tất cả"}
              </button>
              <button
                type="button"
                data-testid="stage-history-filter-failed"
                aria-pressed={filter === "failed"}
                onClick={() => setFilter("failed")}
                className={`rounded px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                  filter === "failed"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {labels.filterFailed ?? "Lỗi"}
              </button>
            </div>
          )}

          {!isLoading && !error && data && data.attempts.length > 0 && (
            <div
              data-testid="stage-history-totals"
              className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground tabular-nums"
            >
              <span className="font-medium text-foreground">
                {(labels.runsCount ?? "{count} lần chạy").replace(
                  "{count}",
                  String(data.totals.runs)
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {`${data.totals.inputTokens.toLocaleString("en-US")} in / ${data.totals.outputTokens.toLocaleString("en-US")} out`}
              </span>
              {data.totals.costUsd !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-foreground">
                    {formatCost(data.totals.costUsd)}
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Loading skeleton */}
      {isLoading && (
        <div
          data-testid="stage-history-loading"
          aria-busy="true"
          className="grid grid-cols-1 gap-3 xl:grid-cols-2"
        >
          <div className="flex h-36 flex-col gap-3 rounded-lg border border-l-4 border-l-muted bg-card/70 p-3.5 xl:col-span-2 animate-pulse motion-reduce:animate-none">
            <div className="flex items-center justify-between gap-2">
              <div className="h-4 w-44 rounded bg-muted" />
              <div className="h-4 w-28 rounded bg-muted" />
            </div>
            <div className="h-12 w-full rounded bg-muted/70" />
            <div className="mt-auto flex gap-2">
              <div className="h-7 w-16 rounded bg-muted" />
              <div className="h-7 w-16 rounded bg-muted" />
              <div className="h-7 w-16 rounded bg-muted" />
            </div>
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div
          data-testid="stage-history-error"
          className="rounded-md border border-red-600/25 bg-red-50/75 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-400"
        >
          {error}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && data && data.attempts.length === 0 && (
        <p
          data-testid="stage-history-empty"
          className="py-2 text-xs text-muted-foreground"
        >
          {labels.empty ?? "Stage này chưa chạy"}
        </p>
      )}

      {/* Cards Grid */}
      {!isLoading && !error && visibleAttempts.length > 0 && (
        <div
          data-testid="stage-history-grid"
          className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-2"
        >
          {visibleAttempts.map(({ attempt, displayNumber }) => (
            <AttemptCard
              key={attempt.id}
              attempt={attempt}
              displayNumber={displayNumber}
              isLatest={attempt.id === latestAttemptId}
              labels={labels}
              onOpenDialog={openDialog}
            />
          ))}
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
    </section>
  )
}
