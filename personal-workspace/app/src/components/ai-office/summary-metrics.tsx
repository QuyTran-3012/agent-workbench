export interface MetricItem {
  label: string
  value: number | string
  onClick?: () => void
  active?: boolean
  className?: string
  testId?: string
}

export function SummaryMetrics({ items }: { items: MetricItem[] }) {
  const colsClass = items.length >= 5 ? "sm:grid-cols-5" : "sm:grid-cols-4"
  return (
    <dl className={`grid grid-cols-2 gap-3 ${colsClass}`}>
      {items.map((i) => {
        const isInteractive = typeof i.onClick === "function"
        return (
          <div
            key={i.label}
            role={isInteractive ? "button" : undefined}
            tabIndex={isInteractive ? 0 : undefined}
            onClick={i.onClick}
            onKeyDown={
              isInteractive
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      i.onClick?.()
                    }
                  }
                : undefined
            }
            data-testid={i.testId}
            aria-pressed={isInteractive ? Boolean(i.active) : undefined}
            className={`rounded-lg border p-3 text-left transition-colors ${
              isInteractive
                ? "cursor-pointer hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
                : ""
            } ${i.active ? "border-destructive bg-destructive/10 ring-1 ring-destructive" : ""} ${i.className ?? ""}`}
          >
            <dt className="text-xs text-muted-foreground">{i.label}</dt>
            <dd className="text-2xl font-bold tabular-nums">{i.value}</dd>
          </div>
        )
      })}
    </dl>
  )
}
