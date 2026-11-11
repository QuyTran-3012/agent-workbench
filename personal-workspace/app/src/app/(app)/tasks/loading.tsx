import { Skeleton } from "@/components/ui/skeleton"
import { getLocale } from "@/lib/get-locale"
import { getTasksMessages } from "@/modules/tasks/messages"

export default async function TasksLoadingPage() {
  const locale = await getLocale()
  const t = getTasksMessages(locale)

  return (
    <div
      aria-busy="true"
      aria-label={t.loadingLabel}
      className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-4 md:px-6 md:py-6 lg:px-8"
    >
      {/* Header skeleton */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-40 motion-reduce:animate-none" />
          <Skeleton className="h-4 w-72 max-w-full motion-reduce:animate-none" />
        </div>
        <Skeleton className="h-10 w-32 rounded-lg motion-reduce:animate-none" />
      </div>

      {/* Filters skeleton */}
      <div className="flex flex-col gap-3">
        <Skeleton className="h-10 w-56 rounded-lg motion-reduce:animate-none" />
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <Skeleton className="h-10 flex-1 rounded-lg motion-reduce:animate-none" />
          <div className="flex gap-2">
            <Skeleton className="h-10 w-24 rounded-lg motion-reduce:animate-none" />
            <Skeleton className="h-10 w-36 rounded-lg motion-reduce:animate-none" />
          </div>
        </div>
      </div>

      {/* Desktop table skeleton */}
      <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
        <div className="border-b border-border bg-muted/40 px-4 py-3">
          <Skeleton className="h-4 w-full motion-reduce:animate-none" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="flex items-center gap-4 px-4 py-3.5">
              <Skeleton className="h-4 w-20 shrink-0 motion-reduce:animate-none" />
              <Skeleton className="h-4 flex-1 motion-reduce:animate-none" />
              <Skeleton className="h-6 w-24 shrink-0 rounded-md motion-reduce:animate-none" />
              <Skeleton className="h-6 w-20 shrink-0 rounded-md motion-reduce:animate-none" />
              <Skeleton className="h-4 w-24 shrink-0 motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      </div>

      {/* Mobile card skeleton */}
      <div className="flex flex-col gap-3 md:hidden">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-24 motion-reduce:animate-none" />
              <Skeleton className="h-6 w-20 rounded-md motion-reduce:animate-none" />
            </div>
            <Skeleton className="h-5 w-full motion-reduce:animate-none" />
            <div className="flex gap-2">
              <Skeleton className="h-6 w-20 rounded-md motion-reduce:animate-none" />
              <Skeleton className="h-6 w-24 rounded-md motion-reduce:animate-none" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
