"use client"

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
}: AgentNodeProps) {
  const statusStyle = NODE_STATUS_STYLE[status]
  const isRunning = status === "running"

  return (
    <li
      tabIndex={0}
      data-testid={`node-${stage}`}
      data-status={status}
      className={`ai-stage-node relative flex min-w-0 flex-col gap-1 rounded-lg p-3 focus-visible:outline-2 focus-visible:outline-ring ${isRunning ? "pb-3.5" : ""} ${statusStyle.card}`}
    >
      <span className={`relative z-[1] truncate text-sm font-semibold ${statusStyle.title}`.trim()}>
        {stageLabel}
      </span>
      <div className="relative z-[1] flex items-center justify-between gap-2">
        <StatusIndicator status={status} label={statusLabel} />
        {isRunning && startedAt && (
          <ElapsedTimer
            startedAt={startedAt}
            isRunning
            testId={`elapsed-${stage}`}
            className="text-xs font-medium text-primary"
          />
        )}
      </div>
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
    </li>
  )
}
