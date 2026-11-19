export function TaskCard({ taskKey, title, state }: { taskKey: string; title: string; state: string }) {
  return (
    <li tabIndex={0} className="rounded-lg border p-3 focus-visible:outline-2 focus-visible:outline-ring">
      <div className="text-xs font-semibold text-muted-foreground">{taskKey}</div>
      <div className="line-clamp-2 text-sm [overflow-wrap:anywhere]">{title}</div>
      <div className="mt-1 text-xs">{state}</div>
    </li>
  )
}
