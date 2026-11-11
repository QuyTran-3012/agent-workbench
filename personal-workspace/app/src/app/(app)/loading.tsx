import { Card, CardContent, CardHeader } from "@/components/ui/card"

export default function TodayLoading() {
  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-4 md:px-6 md:py-6 lg:px-8 animate-pulse">
      {/* Header skeleton */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="h-8 w-40 rounded-lg bg-muted" />
          <div className="h-4 w-64 rounded-md bg-muted/60" />
        </div>
        <div className="h-9 w-32 rounded-lg bg-muted" />
      </div>

      {/* Grid skeleton */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
        {/* Main column */}
        <Card className="rounded-xl border border-border bg-card">
          <CardHeader className="pb-3 border-b border-border/60">
            <div className="h-5 w-48 rounded bg-muted" />
          </CardHeader>
          <CardContent className="flex flex-col gap-4 p-5">
            <div className="flex flex-col gap-2">
              <div className="h-4 w-28 rounded bg-muted/80" />
              <div className="h-14 w-full rounded-lg bg-muted/40" />
              <div className="h-14 w-full rounded-lg bg-muted/40" />
            </div>
            <div className="flex flex-col gap-2 pt-3 border-t border-border/40">
              <div className="h-4 w-36 rounded bg-muted/80" />
              <div className="h-14 w-full rounded-lg bg-muted/40" />
            </div>
          </CardContent>
        </Card>

        {/* Aside column */}
        <div className="flex flex-col gap-6">
          <Card className="rounded-xl border border-border bg-card">
            <CardHeader className="pb-3 border-b border-border/60">
              <div className="h-5 w-36 rounded bg-muted" />
            </CardHeader>
            <CardContent className="flex flex-col gap-3 p-5">
              <div className="h-10 w-full rounded bg-muted/40" />
              <div className="h-10 w-full rounded bg-muted/40" />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
