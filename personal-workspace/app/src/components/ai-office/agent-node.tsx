import type { NodeStatus, NodeUsage } from "@/modules/ai-office/event-projection"
import { NODE_STATUS_STYLE, StatusIndicator } from "./status-indicator"

export interface AgentNodeProps {
  stage: string
  stageLabel: string
  status: NodeStatus
  statusLabel: string
  cli?: string
  role?: string
  usage?: NodeUsage
}

export function AgentNode({ stage, stageLabel, status, statusLabel, cli, role, usage }: AgentNodeProps) {
  const statusStyle = NODE_STATUS_STYLE[status]
  return (
    <li
      tabIndex={0}
      data-testid={`node-${stage}`}
      data-status={status}
      className={`relative flex min-w-0 flex-col gap-1 rounded-lg p-3 focus-visible:outline-2 focus-visible:outline-ring ${statusStyle.card}`}
    >
      {status === "running" && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-px rounded-[inherit] ring-2 ring-primary/45 animate-pulse motion-reduce:animate-none"
        />
      )}
      <span className={`truncate text-sm font-semibold ${statusStyle.title}`.trim()}>{stageLabel}</span>
      <StatusIndicator status={status} label={statusLabel} />
      {(cli || role) && (
        <span className="truncate text-xs text-muted-foreground">{[role, cli].filter(Boolean).join(" / ")}</span>
      )}
      {usage && (
        <span data-testid={`usage-${stage}`} className="truncate text-xs text-muted-foreground">
          {`${usage.inputTokens.toLocaleString("en-US")} in / ${usage.outputTokens.toLocaleString("en-US")} out`}
          {usage.costUsd !== null && ` · $${usage.costUsd.toFixed(4)}`}
        </span>
      )}
    </li>
  )
}
