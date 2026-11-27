import { Skeleton } from "@/components/ui/skeleton"

export default function AiOfficeWorkLoading() {
  return (
    <section
      className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6"
      aria-busy="true"
    >
      <span className="sr-only">Đang tải…</span>

      {/* Breadcrumb & header */}
      <header className="flex flex-col gap-2">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </header>

      {/* Tabs bar */}
      <div className="flex flex-wrap gap-2 border-b pb-2">
        <Skeleton className="h-8 w-24 rounded-md" />
        <Skeleton className="h-8 w-24 rounded-md" />
        <Skeleton className="h-8 w-24 rounded-md" />
      </div>

      {/* Filter & action row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-9 w-56 rounded-md" />
        <Skeleton className="h-9 w-32 rounded-md" />
      </div>

      {/* Work cards */}
      <div className="flex flex-col gap-3">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    </section>
  )
}
