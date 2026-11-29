"use client"

import { useState } from "react"
import {
  MISSION_STAGES,
  type EdgeStatus,
  type MissionState,
} from "@/modules/ai-office/event-projection"
import type { EventRecord } from "@/modules/ai-office/types"
import { StatusIndicator } from "./status-indicator"

export type ActivityTabId = "handoff" | "timeline" | "log"

const MAX_LOG_LINES = 200

export interface RelativeTimeLabels {
  justNow?: string
  secondsAgo?: string
  minutesAgo?: string
  hoursAgo?: string
  daysAgo?: string
}

export interface ActivityTabsLabels {
  title?: string
  handoff?: string
  handoffCount?: string
  timeline?: string
  logCount?: string
  emptyContext?: string
  emptyHandoffs?: string
  emptyTimeline?: string
  relativeTime?: RelativeTimeLabels
}

/**
 * Format an ISO timestamp into a concise relative time string using optional labels
 * (defaulting to Vietnamese).
 */
export function formatRelativeTimeVi(
  iso: string,
  nowMs: number = Date.now(),
  labels?: RelativeTimeLabels
): string {
  const ts = Date.parse(iso)
  if (Number.isNaN(ts)) return iso
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000))
  if (diffSec < 10) return labels?.justNow ?? "vừa xong"
  if (diffSec < 60) {
    return (labels?.secondsAgo ?? "{count} giây trước").replace("{count}", String(diffSec))
  }
  if (diffSec < 3600) {
    return (labels?.minutesAgo ?? "{count} phút trước").replace(
      "{count}",
      String(Math.floor(diffSec / 60))
    )
  }
  if (diffSec < 86400) {
    return (labels?.hoursAgo ?? "{count} giờ trước").replace(
      "{count}",
      String(Math.floor(diffSec / 3600))
    )
  }
  return (labels?.daysAgo ?? "{count} ngày trước").replace(
    "{count}",
    String(Math.floor(diffSec / 86400))
  )
}

export interface ActivityTabsProps {
  edges: Record<string, EdgeStatus>
  nodes: MissionState["nodes"]
  log: EventRecord[]
  stageLabel: (s: string) => string
  edgeLabels: Record<EdgeStatus, string>
  emptyLogLabel: string
  hasContext?: boolean
  emptyContextLabel?: string
  labels?: ActivityTabsLabels
  defaultTab?: ActivityTabId
  now?: number
}

export function ActivityTabs({
  edges,
  nodes,
  log,
  stageLabel,
  edgeLabels,
  emptyLogLabel,
  hasContext = true,
  emptyContextLabel,
  labels,
  defaultTab = "handoff",
  now,
}: ActivityTabsProps) {
  const [activeTab, setActiveTab] = useState<ActivityTabId>(defaultTab)

  const resolvedEmptyContext =
    emptyContextLabel ?? labels?.emptyContext ?? "Chọn một plan hoặc task để xem hoạt động"
  const headingLabel = labels?.title ?? "Hoạt động"

  const sortedEdgeKeys = Object.keys(edges).sort((a, b) => {
    const aFailed = edges[a] === "failed"
    const bFailed = edges[b] === "failed"
    if (aFailed !== bFailed) return aFailed ? -1 : 1
    return 0
  })

  const startedStages = MISSION_STAGES.filter((s) => nodes[s]?.startedAt)
  const logLines = log.slice(-MAX_LOG_LINES)

  const tabs: Array<{ id: ActivityTabId; label: string }> = [
    {
      id: "handoff",
      label:
        sortedEdgeKeys.length > 0
          ? (labels?.handoffCount ?? "Handoff ({count})").replace(
              "{count}",
              String(sortedEdgeKeys.length)
            )
          : (labels?.handoff ?? "Handoff"),
    },
    {
      id: "timeline",
      label: labels?.timeline ?? "Dòng thời gian",
    },
    {
      id: "log",
      label: (labels?.logCount ?? "Nhật ký ({count})").replace("{count}", String(log.length)),
    },
  ]

  return (
    <section
      aria-label={headingLabel}
      data-testid="activity-tabs"
      className="flex min-w-0 flex-col gap-3 rounded-lg border bg-card/40 p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {headingLabel}
        </h2>
        <div role="tablist" aria-label={headingLabel} className="flex flex-wrap gap-1">
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`activity-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                  isSelected
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {activeTab === "handoff" && (
        <div role="tabpanel" data-testid="activity-panel-handoff" className="min-w-0">
          {!hasContext ? (
            <p data-testid="activity-empty-context" className="text-xs text-muted-foreground">
              {resolvedEmptyContext}
            </p>
          ) : sortedEdgeKeys.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {sortedEdgeKeys.map((k) => {
                const [from, to] = k.split("->")
                const status = edges[k]
                const isRejected = status === "failed"
                return (
                  <li
                    key={k}
                    data-testid={`handoff-edge-${k}`}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded px-2 py-1 text-xs ${
                      isRejected
                        ? "bg-red-50/70 text-red-700 dark:bg-red-950/30 dark:text-red-300"
                        : ""
                    }`}
                  >
                    <span className="truncate font-medium">
                      {stageLabel(from)} → {stageLabel(to)}
                    </span>
                    <StatusIndicator status={status} label={edgeLabels[status]} />
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              {labels?.emptyHandoffs ?? "Chưa có bàn giao nào"}
            </p>
          )}
        </div>
      )}

      {activeTab === "timeline" && (
        <div role="tabpanel" data-testid="activity-panel-timeline" className="min-w-0">
          {!hasContext ? (
            <p data-testid="activity-empty-context" className="text-xs text-muted-foreground">
              {resolvedEmptyContext}
            </p>
          ) : startedStages.length > 0 ? (
            <ol className="flex flex-col gap-1.5 text-xs">
              {startedStages.map((s) => {
                const startedAt = nodes[s].startedAt!
                return (
                  <li key={s} className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{stageLabel(s)}</span>
                    <time
                      dateTime={startedAt}
                      title={startedAt}
                      className="shrink-0 tabular-nums text-muted-foreground"
                    >
                      {formatRelativeTimeVi(startedAt, now, labels?.relativeTime)}
                    </time>
                  </li>
                )
              })}
            </ol>
          ) : (
            <p className="text-xs text-muted-foreground">
              {labels?.emptyTimeline ?? "Chưa có mốc thời gian nào"}
            </p>
          )}
        </div>
      )}

      {activeTab === "log" && (
        <div role="tabpanel" data-testid="activity-panel-log" className="min-w-0">
          {!hasContext ? (
            <p data-testid="activity-empty-context" className="text-xs text-muted-foreground">
              {resolvedEmptyContext}
            </p>
          ) : (
            <pre
              tabIndex={0}
              data-testid="terminal-viewer"
              className="max-h-64 overflow-auto rounded-lg border bg-muted/40 p-3 text-xs"
            >
              {logLines.length > 0
                ? logLines.map((e) => `#${e.id} ${e.type}`).join("\n")
                : emptyLogLabel}
            </pre>
          )}
        </div>
      )}
    </section>
  )
}
