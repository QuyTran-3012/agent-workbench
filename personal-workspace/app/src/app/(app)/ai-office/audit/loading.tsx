import { Skeleton } from "@/components/ui/skeleton"

export default function AiOfficeAuditLoading() {
  return (
    <section
      className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6"
      aria-busy="true"
    >
      <span className="sr-only">Đang tải…</span>

      {/* Breadcrumb & header */}
      <header className="flex flex-col gap-2">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </header>

      {/* Filter form */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
        <Skeleton className="h-8 w-48 rounded-md" />
        <Skeleton className="h-8 w-48 rounded-md" />
        <Skeleton className="h-8 w-24 rounded-md" />
      </div>

      {/* Audit log table */}
      <div className="rounded-xl border bg-card p-4 flex flex-col gap-3">
        <Skeleton className="h-8 w-full rounded" />
        <Skeleton className="h-10 w-full rounded" />
        <Skeleton className="h-10 w-full rounded" />
        <Skeleton className="h-10 w-full rounded" />
        <Skeleton className="h-10 w-full rounded" />
      </div>
    </section>
  )
}
