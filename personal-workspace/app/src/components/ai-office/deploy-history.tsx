"use client"

import * as React from "react"
import Link from "next/link"
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  GitBranch,
  Rocket,
} from "lucide-react"

import type { Dictionary, Locale } from "@/lib/i18n"
import type {
  DeployHistoryRow,
  DeployHistorySummary,
  DeployPushStatus,
  DeployStageStatus,
} from "@/modules/ai-office/deploy-history"
import { formatRelativeTimeVi } from "./activity-tabs"
import { formatDateTime, formatDuration } from "./jobs-format"

export type DeployHistoryLabels = Dictionary["aiOffice"]["releases"]

export interface DeployHistoryProjectOption {
  id: string
  key: string
  name: string
}

export interface DeployHistoryProps {
  rows: DeployHistoryRow[]
  projects: DeployHistoryProjectOption[]
  selectedProject?: string
  selectedStatus?: string
  summary?: DeployHistorySummary
  labels: DeployHistoryLabels
  locale: Locale
  now?: number
  defaultExpandedIds?: string[]
}

const PUSH_CHIP_STYLES: Record<Exclude<DeployPushStatus, "none">, string> = {
  pushed:
    "border-emerald-600/30 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300",
  merged_only:
    "border-amber-600/30 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-300",
  failed:
    "border-red-600/30 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300",
}

const DEPLOY_CHIP_STYLES: Record<Exclude<DeployStageStatus, "none">, string> = {
  deployed:
    "border-emerald-600/30 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-300",
  failed:
    "border-red-600/30 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-300",
  skipped:
    "border-border bg-muted text-foreground/80 dark:bg-muted/70 dark:text-muted-foreground",
}

function formatTaskLabel(row: Pick<DeployHistoryRow, "taskKey" | "taskTitle">): string {
  const key = row.taskKey.trim()
  const title = row.taskTitle.trim()
  if (key && title) return `${key} · ${title}`
  return key || title || "—"
}

function computeSummaryFallback(rows: readonly DeployHistoryRow[]): DeployHistorySummary {
  let deployed = 0
  let failed = 0
  for (const r of rows) {
    if (r.deploy === "deployed") deployed += 1
    if (
      r.deploy === "failed" ||
      r.push === "failed" ||
      (r.push === "merged_only" && r.deploy === "none")
    ) {
      failed += 1
    }
  }
  const latest = rows[0]
  return {
    total: rows.length,
    deployed,
    failed,
    ...(latest
      ? {
          latestAt: latest.at,
          latestDeploy: latest.deploy,
          latestPush: latest.push,
        }
      : {}),
  }
}

function resolveLatestStatusLabel(
  summary: DeployHistorySummary,
  labels: DeployHistoryLabels
): string | null {
  if (!summary.latestAt) return null
  if (summary.latestDeploy && summary.latestDeploy !== "none") {
    return labels.deployStatuses[summary.latestDeploy]
  }
  if (summary.latestPush && summary.latestPush !== "none") {
    return labels.pushStatuses[summary.latestPush]
  }
  return labels.deployStatuses.none
}

function hasExpandableReason(row: DeployHistoryRow): boolean {
  if (!row.reason) return false
  return row.deploy === "failed" || row.push === "failed" || row.push === "merged_only"
}

export function DeployHistory({
  rows,
  projects,
  selectedProject,
  selectedStatus,
  summary: summaryProp,
  labels,
  locale,
  now,
  defaultExpandedIds,
}: DeployHistoryProps) {
  const [renderNow] = React.useState(() => now ?? Date.now())
  const effectiveNow = now ?? renderNow

  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(
    () => new Set(defaultExpandedIds ?? [])
  )
  const [copiedId, setCopiedId] = React.useState<string | null>(null)
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  const summary = summaryProp ?? computeSummaryFallback(rows)
  const latestStatusLabel = resolveLatestStatusLabel(summary, labels)

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleCopySha = async (rowId: string, sha: string) => {
    if (!sha) return
    try {
      await navigator.clipboard?.writeText(sha)
      setCopiedId(rowId)
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => {
        setCopiedId((cur) => (cur === rowId ? null : cur))
      }, 2000)
    } catch {
      // Clipboard API unavailable in restricted contexts; fail quietly.
    }
  }

  const submitOnSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    e.currentTarget.form?.requestSubmit()
  }

  const hasActiveFilters = Boolean(selectedProject || selectedStatus)

  const renderPushChip = (row: DeployHistoryRow) => {
    if (row.push === "none") {
      return (
        <span className="text-xs text-muted-foreground">
          {labels.pushStatuses.none}
        </span>
      )
    }
    const showPushExpand =
      row.push !== "pushed" && row.deploy !== "failed" && Boolean(row.reason)
    const isExpanded = expandedIds.has(row.id)
    const reasonId = `deploy-reason-${row.id}`

    if (showPushExpand) {
      return (
        <button
          type="button"
          onClick={() => toggleExpand(row.id)}
          aria-expanded={isExpanded}
          aria-controls={reasonId}
          title={row.reason}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-opacity hover:opacity-85 ${PUSH_CHIP_STYLES[row.push]}`}
        >
          <span>{labels.pushStatuses[row.push]}</span>
          {isExpanded ? (
            <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
          )}
        </button>
      )
    }

    return (
      <span
        data-testid={`push-chip-${row.push}`}
        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${PUSH_CHIP_STYLES[row.push]}`}
      >
        {labels.pushStatuses[row.push]}
      </span>
    )
  }

  const renderDeployChip = (row: DeployHistoryRow) => {
    if (row.deploy === "none") {
      return (
        <span className="text-xs text-muted-foreground">
          {labels.deployStatuses.none}
        </span>
      )
    }
    if (row.deploy === "failed") {
      const isExpanded = expandedIds.has(row.id)
      const reasonId = `deploy-reason-${row.id}`
      if (row.reason) {
        return (
          <button
            type="button"
            data-testid={`deploy-chip-failed-${row.id}`}
            onClick={() => toggleExpand(row.id)}
            aria-expanded={isExpanded}
            aria-controls={reasonId}
            aria-label={`${labels.deployStatuses.failed} — ${isExpanded ? labels.hideReason : labels.showReason}`}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-opacity hover:opacity-85 ${DEPLOY_CHIP_STYLES.failed}`}
          >
            <span>{labels.deployStatuses.failed}</span>
            {isExpanded ? (
              <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
            )}
          </button>
        )
      }
      return (
        <span
          data-testid={`deploy-chip-failed-${row.id}`}
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${DEPLOY_CHIP_STYLES.failed}`}
        >
          {labels.deployStatuses.failed}
        </span>
      )
    }
    if (row.deploy === "skipped") {
      return (
        <span
          data-testid={`deploy-chip-skipped-${row.id}`}
          title={row.reason}
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${DEPLOY_CHIP_STYLES.skipped}`}
        >
          {labels.deployStatuses.skipped}
        </span>
      )
    }
    return (
      <span
        data-testid={`deploy-chip-deployed-${row.id}`}
        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${DEPLOY_CHIP_STYLES.deployed}`}
      >
        {labels.deployStatuses.deployed}
      </span>
    )
  }

  const renderShaCopy = (row: DeployHistoryRow) => {
    if (!row.shortSha && !row.branch) {
      return <span className="text-xs text-muted-foreground">—</span>
    }
    const isCopied = copiedId === row.id
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 font-mono text-xs">
        {row.branch && (
          <span
            className="max-w-[160px] truncate text-foreground"
            title={row.branch}
          >
            {row.branch}
          </span>
        )}
        {row.shortSha && (
          <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-foreground">
            <span title={row.sha}>{row.shortSha}</span>
            {row.sha && (
              <button
                type="button"
                onClick={() => handleCopySha(row.id, row.sha)}
                aria-label={isCopied ? labels.copiedSha : labels.copySha}
                title={isCopied ? labels.copiedSha : labels.copySha}
                className="inline-flex items-center justify-center rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
              >
                {isCopied ? (
                  <Check className="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="size-3" aria-hidden="true" />
                )}
              </button>
            )}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="flex min-w-0 max-w-full flex-col gap-4">
      {/* Filters & summary */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground">
        <div
          data-testid="deploy-history-summary"
          className="flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
            <span className="font-medium text-foreground">{labels.latestLabel}:</span>
            {summary.latestAt && latestStatusLabel ? (
              <span className="inline-flex items-center gap-1.5">
                <time
                  dateTime={summary.latestAt}
                  title={formatDateTime(summary.latestAt, locale)}
                  className="text-foreground"
                >
                  {formatRelativeTimeVi(summary.latestAt, effectiveNow, labels.relativeTime)}
                </time>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-foreground">{latestStatusLabel}</span>
              </span>
            ) : (
              <span>{labels.latestEmpty}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span className="text-muted-foreground">
              {labels.counters.total}:{" "}
              <strong className="font-semibold text-foreground">{summary.total}</strong>
            </span>
            <span className="text-muted-foreground">
              {labels.counters.deployed}:{" "}
              <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
                {summary.deployed}
              </strong>
            </span>
            <span className="text-muted-foreground">
              {labels.counters.failed}:{" "}
              <strong className="font-semibold text-red-700 dark:text-red-400">
                {summary.failed}
              </strong>
            </span>
          </div>
        </div>

        <form
          key={`${selectedProject ?? ""}|${selectedStatus ?? ""}`}
          method="GET"
          action="/ai-office/releases"
          className="flex flex-wrap items-end gap-3"
        >
          <div className="flex w-full flex-col gap-1 sm:w-auto">
            <label
              htmlFor="deploy-project-filter"
              className="text-xs font-medium text-muted-foreground"
            >
              {labels.projectLabel}
            </label>
            <select
              id="deploy-project-filter"
              name="project"
              defaultValue={selectedProject ?? ""}
              onChange={submitOnSelectChange}
              className="h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring sm:w-52 dark:[color-scheme:dark] [color-scheme:light]"
            >
              <option value="">{labels.allProjects}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex w-full flex-col gap-1 sm:w-auto">
            <label
              htmlFor="deploy-status-filter"
              className="text-xs font-medium text-muted-foreground"
            >
              {labels.statusLabel}
            </label>
            <select
              id="deploy-status-filter"
              name="status"
              defaultValue={selectedStatus ?? ""}
              onChange={submitOnSelectChange}
              className="h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring sm:w-40 dark:[color-scheme:dark] [color-scheme:light]"
            >
              <option value="">{labels.statusOptions.all}</option>
              <option value="deployed">{labels.statusOptions.deployed}</option>
              <option value="failed">{labels.statusOptions.failed}</option>
              <option value="skipped">{labels.statusOptions.skipped}</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="inline-flex h-8 items-center justify-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {labels.filterBtn}
            </button>
            {hasActiveFilters && (
              <Link
                href="/ai-office/releases"
                className="text-xs text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
              >
                {labels.clearFilterBtn}
              </Link>
            )}
          </div>
        </form>
      </div>

      {/* Empty state or list */}
      {rows.length === 0 ? (
        <div
          data-testid="deploy-history-empty"
          className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card px-4 py-10 text-center"
        >
          <Rocket className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">{labels.emptyTitle}</p>
          <p className="max-w-xl text-xs text-muted-foreground">{labels.emptyHint}</p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden w-full max-w-full overflow-hidden rounded-xl border bg-card md:block">
            <div className="w-full overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b bg-muted/50 text-xs font-semibold uppercase text-muted-foreground">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3">{labels.colTime}</th>
                    <th className="whitespace-nowrap px-4 py-3">{labels.colProject}</th>
                    <th className="px-4 py-3">{labels.colTask}</th>
                    <th className="whitespace-nowrap px-4 py-3">{labels.colBranchSha}</th>
                    <th className="whitespace-nowrap px-4 py-3">{labels.colPush}</th>
                    <th className="whitespace-nowrap px-4 py-3">{labels.colDeploy}</th>
                    <th className="whitespace-nowrap px-4 py-3">{labels.colPort}</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right">{labels.colDuration}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row) => {
                    const taskLabel = formatTaskLabel(row)
                    const expandable = hasExpandableReason(row)
                    const isExpanded = expandable && expandedIds.has(row.id)
                    const reasonId = `deploy-reason-${row.id}`
                    return (
                      <React.Fragment key={row.id}>
                        <tr className="align-middle transition-colors hover:bg-muted/30">
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                            <time
                              dateTime={row.at}
                              title={formatDateTime(row.at, locale)}
                            >
                              {formatRelativeTimeVi(row.at, effectiveNow, labels.relativeTime)}
                            </time>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-foreground">
                            {row.projectKey || "—"}
                          </td>
                          <td className="max-w-[260px] min-w-0 px-4 py-3 text-xs font-medium text-foreground">
                            <span className="block truncate" title={taskLabel}>
                              {taskLabel}
                            </span>
                          </td>
                          <td className="px-4 py-3">{renderShaCopy(row)}</td>
                          <td className="whitespace-nowrap px-4 py-3">{renderPushChip(row)}</td>
                          <td className="whitespace-nowrap px-4 py-3">{renderDeployChip(row)}</td>
                          <td
                            className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-muted-foreground"
                            title={row.projectName}
                          >
                            {row.port !== undefined ? `:${row.port}` : "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-muted-foreground">
                            {formatDuration(row.durationMs)}
                          </td>
                        </tr>
                        {isExpanded && row.reason && (
                          <tr
                            id={reasonId}
                            data-testid={`deploy-reason-row-${row.id}`}
                            className="bg-red-50/40 dark:bg-red-950/20"
                          >
                            <td colSpan={8} className="px-4 py-2.5 text-xs">
                              <div className="flex flex-col gap-1">
                                <span className="font-medium text-red-800 dark:text-red-300">
                                  {labels.reasonLabel}:
                                </span>
                                <pre className="whitespace-pre-wrap break-words font-mono text-xs text-foreground [overflow-wrap:anywhere]">
                                  {row.reason}
                                </pre>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards (< md, zero horizontal overflow at 390px) */}
          <ul
            data-testid="deploy-history-cards"
            className="flex min-w-0 max-w-full flex-col gap-3 md:hidden"
          >
            {rows.map((row) => {
              const taskLabel = formatTaskLabel(row)
              const expandable = hasExpandableReason(row)
              const isExpanded = expandable && expandedIds.has(row.id)
              const reasonId = `deploy-reason-mobile-${row.id}`
              return (
                <li
                  key={row.id}
                  className="flex min-w-0 max-w-full flex-col gap-2.5 overflow-hidden rounded-xl border bg-card p-3.5 text-xs"
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p
                        className="line-clamp-2 font-medium text-foreground [overflow-wrap:anywhere]"
                        title={taskLabel}
                      >
                        {taskLabel}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-muted-foreground">
                        <span className="font-mono font-medium text-foreground">
                          {row.projectKey || "—"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <time
                          dateTime={row.at}
                          title={formatDateTime(row.at, locale)}
                        >
                          {formatRelativeTimeVi(row.at, effectiveNow, labels.relativeTime)}
                        </time>
                      </p>
                    </div>
                    <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                      {formatDuration(row.durationMs)}
                    </span>
                  </div>

                  <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                    <GitBranch className="size-3.5 shrink-0" aria-hidden="true" />
                    <div className="min-w-0 flex-1">{renderShaCopy(row)}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">{labels.colPush}:</span>
                    {renderPushChip(row)}
                    <span className="text-muted-foreground">{labels.colDeploy}:</span>
                    {renderDeployChip(row)}
                    {row.port !== undefined && (
                      <span
                        className="ml-auto font-mono tabular-nums text-muted-foreground"
                        title={row.projectName}
                      >
                        :{row.port}
                      </span>
                    )}
                  </div>

                  {isExpanded && row.reason && (
                    <div
                      id={reasonId}
                      data-testid={`deploy-reason-card-${row.id}`}
                      className="rounded-lg border border-red-600/20 bg-red-50/50 p-2.5 dark:border-red-500/20 dark:bg-red-950/20"
                    >
                      <p className="font-medium text-red-800 dark:text-red-300">
                        {labels.reasonLabel}:
                      </p>
                      <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-[11px] text-foreground [overflow-wrap:anywhere]">
                        {row.reason}
                      </pre>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
