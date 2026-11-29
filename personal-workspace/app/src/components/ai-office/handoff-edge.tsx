import type { EdgeStatus } from "@/modules/ai-office/event-projection"
import { StatusIndicator } from "./status-indicator"

export function HandoffEdge({ from, to, status, label }: { from: string; to: string; status: EdgeStatus; label: string }) {
  return (
    <li data-status={status} className="flex items-center gap-2 text-xs">
      <span className="truncate">
        {from} → {to}
      </span>
      <StatusIndicator status={status} label={label} />
    </li>
  )
}
