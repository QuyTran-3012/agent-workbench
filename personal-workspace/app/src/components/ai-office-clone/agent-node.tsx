import type { NodeStatus } from "@/modules/ai-office-clone/event-projection"
import { StatusIndicator } from "./status-indicator"

export interface AgentNodeProps {
  stage: string
  stageLabel: string
  status: NodeStatus
  statusLabel: string
  cli?: string
  role?: string
}

export function AgentNode({ stage, stageLabel, status, statusLabel, cli, role }: AgentNodeProps) {
  const ring =
    status === "running"
      ? "border-primary animate-pulse motion-reduce:animate-none"
      : status === "failed"
        ? "border-destructive"
        : ""
  return (
    <li
      tabIndex={0}
      data-testid={`node-${stage}`}
      className={`flex min-w-0 flex-col gap-1 rounded-lg border p-3 focus-visible:outline-2 focus-visible:outline-ring ${ring}`}
    >
      <span className="truncate text-sm font-semibold">{stageLabel}</span>
      <StatusIndicator status={status} label={statusLabel} />
      {(cli || role) && (
        <span className="truncate text-xs text-muted-foreground">{[role, cli].filter(Boolean).join(" / ")}</span>
      )}
    </li>
  )
}
