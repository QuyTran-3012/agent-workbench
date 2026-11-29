import { AlertTriangle, ArrowRight, CheckCircle2, Circle, Loader2, OctagonX, type LucideIcon } from "lucide-react"

import type { EdgeStatus, NodeStatus } from "@/modules/ai-office/event-projection"

const STYLE: Record<
  NodeStatus | EdgeStatus,
  { icon: LucideIcon; cls: string; iconAnim?: string }
> = {
  idle: { icon: Circle, cls: "text-muted-foreground" },
  running: {
    icon: Loader2,
    cls: "text-primary",
    iconAnim: "animate-spin motion-reduce:animate-none",
  },
  transferring: {
    icon: ArrowRight,
    cls: "text-primary",
    iconAnim: "animate-pulse motion-reduce:animate-none",
  },
  completed: { icon: CheckCircle2, cls: "text-emerald-700 dark:text-emerald-400" },
  failed: { icon: OctagonX, cls: "text-destructive" },
  blocked: {
    icon: AlertTriangle,
    cls: "text-amber-800 dark:text-amber-300",
    iconAnim: "animate-pulse motion-reduce:animate-none",
  },
}

/** Shared card surface classes so flow nodes and mobile cards use one status palette. */
export const NODE_STATUS_STYLE: Record<NodeStatus, { card: string; title: string }> = {
  idle: {
    card: "border border-border bg-card text-card-foreground",
    title: "",
  },
  running: {
    card: "border-2 border-primary bg-teal-50/90 text-card-foreground shadow-sm shadow-primary/20 dark:bg-teal-950/50",
    title: "",
  },
  completed: {
    card: "border border-emerald-300 border-l-4 border-l-emerald-600 bg-emerald-50/90 text-card-foreground dark:border-emerald-700 dark:border-l-emerald-400 dark:bg-emerald-950/45",
    title: "",
  },
  failed: {
    card: "border-2 border-destructive bg-red-50/90 text-card-foreground dark:bg-red-950/45",
    title: "text-destructive",
  },
  blocked: {
    card: "border-2 border-dashed border-amber-500 bg-amber-50/90 text-card-foreground dark:border-amber-400 dark:bg-amber-950/45",
    title: "",
  },
}

/** Icon plus text, so status is never conveyed by color alone. */
export function StatusIndicator({ status, label }: { status: NodeStatus | EdgeStatus; label: string }) {
  const { icon: Icon, cls, iconAnim } = STYLE[status]
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${cls}`}>
      <Icon className={iconAnim ? `size-3.5 ${iconAnim}` : "size-3.5"} aria-hidden="true" />
      {label}
    </span>
  )
}
