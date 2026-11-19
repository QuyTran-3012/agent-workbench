export function SummaryMetrics({ items }: { items: Array<{ label: string; value: number }> }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="rounded-lg border p-3">
          <dt className="text-xs text-muted-foreground">{i.label}</dt>
          <dd className="text-2xl font-bold tabular-nums">{i.value}</dd>
        </div>
      ))}
    </dl>
  )
}
