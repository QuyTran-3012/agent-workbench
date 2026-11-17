import type { EdgeStatus } from "@/modules/ai-office-clone/event-projection"
import { StatusIndicator } from "./status-indicator"

export function HandoffEdge({ from, to, status, label }: { from: string; to: string; status: EdgeStatus; label: string }) {
  return (
    <li className="flex items-center gap-2 text-xs">
      <span className="truncate">
        {from} to {to}
      </span>
      <StatusIndicator status={status} label={label} />
    </li>
  )
}
