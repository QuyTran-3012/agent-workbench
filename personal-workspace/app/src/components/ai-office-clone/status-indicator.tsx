import { AlertTriangle, ArrowRight, CheckCircle2, Circle, Loader2, OctagonX, type LucideIcon } from "lucide-react"

import type { EdgeStatus, NodeStatus } from "@/modules/ai-office-clone/event-projection"

const STYLE: Record<NodeStatus | EdgeStatus, { icon: LucideIcon; cls: string; spin?: boolean }> = {
  idle: { icon: Circle, cls: "text-muted-foreground" },
  running: { icon: Loader2, cls: "text-primary", spin: true },
  transferring: { icon: ArrowRight, cls: "text-primary", spin: true },
  completed: { icon: CheckCircle2, cls: "text-emerald-600 dark:text-emerald-400" },
  failed: { icon: OctagonX, cls: "text-destructive" },
  blocked: { icon: AlertTriangle, cls: "text-amber-600 dark:text-amber-400" },
}

/** Icon plus text, so status is never conveyed by color alone. */
export function StatusIndicator({ status, label }: { status: NodeStatus | EdgeStatus; label: string }) {
  const { icon: Icon, cls, spin } = STYLE[status]
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${cls}`}>
      <Icon className={`size-3.5 ${spin ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
      {label}
    </span>
  )
}
