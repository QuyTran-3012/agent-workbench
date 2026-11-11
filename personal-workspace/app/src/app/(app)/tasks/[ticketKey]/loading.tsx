import { Skeleton } from "@/components/ui/skeleton"
import { getLocale } from "@/lib/get-locale"
import { getTasksMessages } from "@/modules/tasks/messages"

export default async function TaskDetailLoadingPage() {
  const locale = await getLocale()
  const t = getTasksMessages(locale)

  return (
    <div
      aria-busy="true"
      aria-label={t.loadingLabel}
      className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-4 md:px-6 md:py-6 lg:px-8"
    >
      {/* Top back button skeleton */}
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-9 w-36 rounded-lg motion-reduce:animate-none" />
        <Skeleton className="h-9 w-28 rounded-lg motion-reduce:animate-none" />
      </div>

      {/* Main 2-column skeleton */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_340px]">
        {/* Left Column */}
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-24 motion-reduce:animate-none" />
              <Skeleton className="h-5 w-20 rounded-md motion-reduce:animate-none" />
              <Skeleton className="h-5 w-24 rounded-md motion-reduce:animate-none" />
            </div>
            <Skeleton className="h-8 w-3/4 motion-reduce:animate-none" />
            <Skeleton className="h-28 w-full rounded-lg motion-reduce:animate-none" />
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-6 w-40 motion-reduce:animate-none" />
            <Skeleton className="h-10 w-full rounded-lg motion-reduce:animate-none" />
            <Skeleton className="h-10 w-full rounded-lg motion-reduce:animate-none" />
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-6 w-32 motion-reduce:animate-none" />
            <Skeleton className="h-24 w-full rounded-lg motion-reduce:animate-none" />
          </div>
        </div>

        {/* Right Column */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-5 w-28 motion-reduce:animate-none" />
            <Skeleton className="h-9 w-full rounded-lg motion-reduce:animate-none" />
            <Skeleton className="h-9 w-full rounded-lg motion-reduce:animate-none" />
            <Skeleton className="h-9 w-full rounded-lg motion-reduce:animate-none" />
            <Skeleton className="h-9 w-full rounded-lg motion-reduce:animate-none" />
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-full motion-reduce:animate-none" />
            <Skeleton className="h-4 w-full motion-reduce:animate-none" />
            <Skeleton className="h-4 w-full motion-reduce:animate-none" />
          </div>
        </div>
      </div>
    </div>
  )
}
