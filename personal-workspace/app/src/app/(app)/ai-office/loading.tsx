import { Skeleton } from "@/components/ui/skeleton"

export default function AiOfficeLoading() {
  return (
    <section
      className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6"
      aria-busy="true"
    >
      <span className="sr-only">Đang tải…</span>

      {/* Header */}
      <header className="flex flex-col gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </header>

      {/* Project chips */}
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-8 w-36 rounded-md" />
        <Skeleton className="h-8 w-32 rounded-md" />
        <Skeleton className="h-8 w-28 rounded-md" />
      </div>

      {/* Collapsed active plans card */}
      <div className="rounded-xl border bg-card px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-5 w-56" />
          <Skeleton className="size-4 rounded" />
        </div>
      </div>

      {/* Stat tiles */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Skeleton className="h-20 rounded-lg" />
        <Skeleton className="h-20 rounded-lg" />
        <Skeleton className="h-20 rounded-lg" />
        <Skeleton className="h-20 rounded-lg" />
        <Skeleton className="h-20 rounded-lg col-span-2 sm:col-span-1" />
      </div>

      {/* Context selector */}
      <div className="flex items-center gap-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-8 w-56 rounded-md" />
        <Skeleton className="h-8 w-28 rounded-md" />
      </div>

      {/* Flow graph canvas */}
      <div className="rounded-xl border bg-card/40 p-6 h-[390px] flex flex-col justify-center gap-8">
        <div className="flex flex-wrap items-center gap-4">
          <Skeleton className="h-24 w-40 rounded-md" />
          <Skeleton className="h-24 w-40 rounded-md" />
          <Skeleton className="h-24 w-40 rounded-md" />
          <Skeleton className="h-24 w-40 rounded-md" />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Skeleton className="h-24 w-40 rounded-md" />
          <Skeleton className="h-24 w-40 rounded-md" />
          <Skeleton className="h-24 w-40 rounded-md" />
        </div>
      </div>
    </section>
  )
}
