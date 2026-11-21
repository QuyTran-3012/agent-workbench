export function StageHeader({ title, count }: { title: string; count?: number }) {
  return (
    <h2 className="text-sm font-semibold text-foreground">
      {title}
      {count !== undefined && (
        <span data-testid="stage-header-count" className="ml-2 text-muted-foreground">{`(${count})`}</span>
      )}
    </h2>
  )
}
