import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bug,
  CalendarClock,
  CheckCircle2,
  CheckSquare2,
  Circle,
  CircleDashed,
  CircleDot,
  Eye,
  Minus,
  Sparkles,
} from "lucide-react"

import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  formatDateOnlyForLocale,
  isTaskDueToday,
  isTaskOverdue,
} from "@/modules/tasks/date"
import { getTasksMessages } from "@/modules/tasks/messages"
import type { TaskPriority, TaskStatus, TaskType } from "@/modules/tasks/types"

const STATUS_STYLE: Record<TaskStatus, string> = {
  backlog: "border-border bg-muted text-muted-foreground",
  to_do: "border-border bg-secondary text-foreground",
  in_progress: "border-primary/30 bg-primary/10 text-primary",
  in_review: "border-chart-3/30 bg-chart-3/10 text-chart-3",
  done: "border-chart-2/30 bg-chart-2/10 text-chart-2",
}

const PRIORITY_STYLE: Record<TaskPriority, string> = {
  low: "border-border bg-muted/60 text-muted-foreground",
  medium: "border-border bg-secondary/80 text-foreground",
  high: "border-chart-3/30 bg-chart-3/10 text-chart-3",
  urgent: "border-destructive/40 bg-destructive/10 text-destructive font-semibold",
}

const TYPE_STYLE: Record<TaskType, string> = {
  task: "border-border bg-background text-foreground",
  bug: "border-destructive/30 bg-destructive/10 text-destructive",
  improvement: "border-primary/30 bg-primary/10 text-primary",
}

function StatusIcon({ status }: { status: TaskStatus }) {
  const iconClass = "size-3.5 shrink-0"
  switch (status) {
    case "backlog":
      return <CircleDashed className={iconClass} aria-hidden="true" />
    case "to_do":
      return <Circle className={iconClass} aria-hidden="true" />
    case "in_progress":
      return <CircleDot className={iconClass} aria-hidden="true" />
    case "in_review":
      return <Eye className={iconClass} aria-hidden="true" />
    case "done":
      return <CheckCircle2 className={iconClass} aria-hidden="true" />
  }
}

function PriorityIcon({ priority }: { priority: TaskPriority }) {
  const iconClass = "size-3.5 shrink-0"
  switch (priority) {
    case "low":
      return <ArrowDown className={iconClass} aria-hidden="true" />
    case "medium":
      return <Minus className={iconClass} aria-hidden="true" />
    case "high":
      return <ArrowUp className={iconClass} aria-hidden="true" />
    case "urgent":
      return <AlertTriangle className={iconClass} aria-hidden="true" />
  }
}

function TypeIcon({ type }: { type: TaskType }) {
  const iconClass = "size-3.5 shrink-0"
  switch (type) {
    case "task":
      return <CheckSquare2 className={iconClass} aria-hidden="true" />
    case "bug":
      return <Bug className={iconClass} aria-hidden="true" />
    case "improvement":
      return <Sparkles className={iconClass} aria-hidden="true" />
  }
}

export function TaskStatusBadge({
  status,
  locale,
  className,
}: {
  status: TaskStatus
  locale: Locale
  className?: string
}) {
  const t = getTasksMessages(locale)
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        STATUS_STYLE[status],
        className
      )}
    >
      <StatusIcon status={status} />
      <span>{t.statuses[status]}</span>
    </span>
  )
}

export function TaskPriorityBadge({
  priority,
  locale,
  className,
}: {
  priority: TaskPriority
  locale: Locale
  className?: string
}) {
  const t = getTasksMessages(locale)
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        PRIORITY_STYLE[priority],
        className
      )}
    >
      <PriorityIcon priority={priority} />
      <span>{t.priorities[priority]}</span>
    </span>
  )
}

export function TaskTypeBadge({
  type,
  locale,
  className,
}: {
  type: TaskType
  locale: Locale
  className?: string
}) {
  const t = getTasksMessages(locale)
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TYPE_STYLE[type],
        className
      )}
    >
      <TypeIcon type={type} />
      <span>{t.types[type]}</span>
    </span>
  )
}

export function TaskDueDateBadge({
  dueDate,
  status,
  todayDate,
  locale,
  className,
}: {
  dueDate: string | null
  status: TaskStatus
  todayDate: string
  locale: Locale
  className?: string
}) {
  const t = getTasksMessages(locale)
  if (!dueDate) {
    return (
      <span className={cn("text-xs text-muted-foreground", className)}>
        <span aria-hidden="true">—</span>
        <span className="sr-only">{t.dueBadge.none}</span>
      </span>
    )
  }

  const overdue = isTaskOverdue(dueDate, status, todayDate)
  const dueToday = isTaskDueToday(dueDate, status, todayDate)
  const formatted = formatDateOnlyForLocale(dueDate, locale, "numeric")

  if (overdue) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive whitespace-nowrap tabular-nums",
          className
        )}
      >
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
        <span>
          {t.dueBadge.overduePrefix} · {formatted}
        </span>
      </span>
    )
  }

  if (dueToday) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border border-chart-3/30 bg-chart-3/10 px-2 py-0.5 text-xs font-medium text-chart-3 whitespace-nowrap tabular-nums",
          className
        )}
      >
        <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
        <span>
          {t.dueBadge.today} · {formatted}
        </span>
      </span>
    )
  }

  return (
    <span
      className={cn(
        "inline-flex items-center text-xs text-muted-foreground whitespace-nowrap tabular-nums",
        className
      )}
    >
      {formatted}
    </span>
  )
}

export function TaskLabelBadge({
  label,
  className,
}: {
  label: string
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-36 items-center truncate rounded-md border border-border bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground",
        className
      )}
      title={label}
    >
      {label}
    </span>
  )
}
