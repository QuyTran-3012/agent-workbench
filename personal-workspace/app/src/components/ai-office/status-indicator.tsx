"use client"

import { useSyncExternalStore } from "react"
import { AlertTriangle, ArrowRight, CheckCircle2, Circle, OctagonX, type LucideIcon } from "lucide-react"

import type { EdgeStatus, NodeStatus } from "@/modules/ai-office/event-projection"

const STYLE: Record<
  Exclude<NodeStatus | EdgeStatus, "running">,
  { icon: LucideIcon; cls: string; iconAnim?: string }
> = {
  idle: { icon: Circle, cls: "text-muted-foreground" },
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

/** Formats non-negative elapsed seconds as "mm:ss" or "h:mm:ss". */
export function formatElapsedSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return "00:00"
  }
  const whole = Math.floor(totalSeconds)
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const seconds = whole % 60
  const mm = String(minutes).padStart(2, "0")
  const ss = String(seconds).padStart(2, "0")
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

/** Computes whole elapsed seconds from an ISO start timestamp to nowMs, or null if invalid. */
export function computeElapsedSeconds(startedAt: string | undefined, nowMs: number): number | null {
  if (!startedAt) return null
  const startMs = Date.parse(startedAt)
  if (Number.isNaN(startMs)) return null
  return Math.max(0, Math.floor((nowMs - startMs) / 1000))
}

function noopSubscribe(): () => void {
  return () => {}
}

function subscribeToClock(onChange: () => void): () => void {
  const timer = setInterval(onChange, 1000)
  return () => clearInterval(timer)
}

/**
 * Live "mm:ss" timer that ticks every second only while running.
 * Renders a stable placeholder on the server to avoid hydration mismatches.
 */
export function ElapsedTimer({
  startedAt,
  isRunning,
  className = "",
  testId = "elapsed-timer",
}: {
  startedAt?: string
  isRunning: boolean
  className?: string
  testId?: string
}) {
  const startMs = startedAt ? Date.parse(startedAt) : Number.NaN
  const active = isRunning && !Number.isNaN(startMs)

  const nowMs = useSyncExternalStore(
    active ? subscribeToClock : noopSubscribe,
    () => (active ? Math.floor(Date.now() / 1000) * 1000 : null),
    () => null
  )

  if (!active || !startedAt) {
    return null
  }

  const elapsed = nowMs === null ? null : Math.max(0, Math.floor((nowMs - startMs) / 1000))
  const text = elapsed === null ? "--:--" : formatElapsedSeconds(elapsed)

  return (
    <time
      dateTime={startedAt}
      data-testid={testId}
      className={`shrink-0 font-mono tabular-nums ${className}`.trim()}
    >
      {text}
    </time>
  )
}

/** Three small bouncing dots used as the compact running indicator. */
export function BouncingDots({ className = "" }: { className?: string }) {
  return (
    <span
      data-testid="running-dots"
      aria-hidden="true"
      className={`inline-flex items-center gap-[3px] ${className}`.trim()}
    >
      <span className="ai-running-dot size-1 rounded-full bg-current animate-[ai-dot-bounce_1.2s_ease-in-out_infinite] motion-reduce:animate-none" />
      <span
        className="ai-running-dot size-1 rounded-full bg-current animate-[ai-dot-bounce_1.2s_ease-in-out_infinite] motion-reduce:animate-none"
        style={{ animationDelay: "150ms" }}
      />
      <span
        className="ai-running-dot size-1 rounded-full bg-current animate-[ai-dot-bounce_1.2s_ease-in-out_infinite] motion-reduce:animate-none"
        style={{ animationDelay: "300ms" }}
      />
    </span>
  )
}

/** Rounded 3px indeterminate progress bar along the bottom edge of a running node. */
export function RunningProgressBar({ testId = "running-progress-bar" }: { testId?: string }) {
  return (
    <span
      aria-hidden="true"
      data-testid={testId}
      className="ai-stage-progress pointer-events-none absolute inset-x-1.5 bottom-1 z-[1] h-[3px] overflow-hidden rounded-full bg-teal-500/20 dark:bg-teal-400/20"
    >
      <span className="ai-stage-progress-bar block h-full w-2/5 rounded-full bg-gradient-to-r from-teal-600 to-blue-600 dark:from-teal-400 dark:to-blue-400 motion-reduce:animate-none" />
    </span>
  )
}

/** Icon (or bouncing dots for running) plus text, so status is never conveyed by color alone. */
export function StatusIndicator({ status, label }: { status: NodeStatus | EdgeStatus; label: string }) {
  if (status === "running") {
    return (
      <span
        aria-live="polite"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary"
      >
        <BouncingDots />
        <span>{label}</span>
      </span>
    )
  }

  const { icon: Icon, cls, iconAnim } = STYLE[status]
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${cls}`}>
      <Icon className={iconAnim ? `size-3.5 ${iconAnim}` : "size-3.5"} aria-hidden="true" />
      {label}
    </span>
  )
}
