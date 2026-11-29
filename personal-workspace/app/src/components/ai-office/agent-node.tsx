"use client"

import type { ReactNode } from "react"
import type { NodeStatus, NodeUsage } from "@/modules/ai-office/event-projection"
import {
  ElapsedTimer,
  NODE_STATUS_STYLE,
  RunningProgressBar,
  StatusIndicator,
} from "./status-indicator"

export interface AgentNodeProps {
  stage: string
  stageLabel: string
  status: NodeStatus
  statusLabel: string
  cli?: string
  role?: string
  startedAt?: string
  usage?: NodeUsage
  isSelected?: boolean
  isDimmed?: boolean
  detailsId?: string
  onSelect?: () => void
  children?: ReactNode
}

export function AgentNode({
  stage,
  stageLabel,
  status,
  statusLabel,
  cli,
  role,
  startedAt,
  usage,
  isSelected = false,
  isDimmed = false,
  detailsId,
  onSelect,
  children,
}: AgentNodeProps) {
  const statusStyle = NODE_STATUS_STYLE[status]
  const isRunning = status === "running"
  const selectedClass = isSelected
    ? "ring-2 ring-primary ring-offset-2 ring-offset-background shadow-md"
    : ""
  const dimmedClass = isDimmed ? "opacity-50" : ""

  return (
    <li className={`flex min-w-0 flex-col gap-1.5 ${dimmedClass}`.trim()}>
      <button
        type="button"
        aria-expanded={isSelected}
        aria-controls={isSelected && children && detailsId ? detailsId : undefined}
        data-testid={`node-${stage}`}
        data-status={status}
        data-selected={isSelected ? "true" : "false"}
        data-dimmed={isDimmed ? "true" : "false"}
        onClick={onSelect}
        className={`ai-stage-node relative flex w-full min-w-0 cursor-pointer flex-col gap-1 rounded-lg p-3 text-left transition-shadow motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-ring ${isRunning ? "pb-3.5" : ""} ${statusStyle.card} ${selectedClass}`.trim()}
      >
        <span className={`relative z-[1] truncate text-sm font-semibold ${statusStyle.title}`.trim()}>
          {stageLabel}
        </span>
        <span className="relative z-[1] flex w-full items-center justify-between gap-2">
          <StatusIndicator status={status} label={statusLabel} />
          {isRunning && startedAt && (
            <ElapsedTimer
              startedAt={startedAt}
              isRunning
              testId={`elapsed-${stage}`}
              className="text-xs font-medium text-primary"
            />
          )}
        </span>
        {(cli || role) && (
          <span className="relative z-[1] truncate text-xs text-muted-foreground">
            {[role, cli].filter(Boolean).join(" / ")}
          </span>
        )}
        {usage && (
          <span data-testid={`usage-${stage}`} className="relative z-[1] truncate text-xs text-muted-foreground">
            {`${usage.inputTokens.toLocaleString("en-US")} in / ${usage.outputTokens.toLocaleString("en-US")} out`}
            {usage.costUsd !== null && ` · $${usage.costUsd.toFixed(4)}`}
          </span>
        )}
        {isRunning && <RunningProgressBar testId={`progress-${stage}`} />}
      </button>
      {isSelected && children}
    </li>
  )
}
