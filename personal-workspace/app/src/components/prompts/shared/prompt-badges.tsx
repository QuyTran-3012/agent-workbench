import { type PromptSourceKey } from "@/modules/prompts/contracts"
import { cn } from "@/lib/utils"

export function SourceBadge({
  source,
  className,
}: {
  source: PromptSourceKey | string
  className?: string
}) {
  const colorMap: Record<string, string> = {
    meigen: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30",
    prompthero: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30",
    "prompts-chat": "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    youmind: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
  }

  const badgeColor =
    colorMap[source] ?? "bg-muted text-muted-foreground border-border"

  const labelMap: Record<string, string> = {
    meigen: "MeiGen",
    prompthero: "PromptHero",
    "prompts-chat": "prompts.chat",
    youmind: "YouMind",
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold uppercase tracking-wider transition-colors",
        badgeColor,
        className
      )}
    >
      {labelMap[source] ?? source}
    </span>
  )
}

export function TypeBadge({
  type,
  className,
}: {
  type: string
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md bg-secondary/80 px-2 py-0.5 text-xs font-medium text-secondary-foreground border border-border/50",
        className
      )}
    >
      {type}
    </span>
  )
}

export function StatusBadge({
  status,
  className,
}: {
  status: string
  className?: string
}) {
  const statusColor: Record<string, string> = {
    succeeded: "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/30",
    ready: "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/30",
    running: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30 animate-pulse",
    cancelling: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
    cancelled: "bg-muted text-muted-foreground border-border",
    failed: "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30",
    waiting_for_user: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 font-bold",
    partial: "bg-yellow-500/10 text-yellow-700 dark:text-yellow-300 border-yellow-500/30",
    queued: "bg-secondary text-secondary-foreground border-border",
    created: "bg-secondary text-secondary-foreground border-border",
  }

  const color =
    statusColor[status] ?? "bg-muted text-muted-foreground border-border"

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium capitalize",
        color,
        className
      )}
    >
      {status.replace(/_/g, " ")}
    </span>
  )
}
