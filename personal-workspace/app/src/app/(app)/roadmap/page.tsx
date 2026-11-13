import { Suspense } from "react"
import { notFound } from "next/navigation"
import { requireUser } from "@/server/session"
import { getEnabledModules } from "@/modules/access/user-modules"
import { canAccess } from "@/modules/access/can-access"
import { RoadmapView } from "@/modules/roadmap/components/roadmap-view"
import { Skeleton } from "@/components/ui/skeleton"

function RoadmapLoading() {
  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto w-full">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-96" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl md:col-span-2" />
      </div>
      <div className="flex gap-4">
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-10 w-32" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
        <div className="lg:col-span-4 space-y-3">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
        <div className="lg:col-span-8 space-y-4">
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}

export default async function RoadmapPage() {
  const user = await requireUser()
  const modules = await getEnabledModules(user.id)
  if (!canAccess({ role: user.role, modules }, "roadmap")) {
    notFound()
  }

  return (
    <Suspense fallback={<RoadmapLoading />}>
      <RoadmapView />
    </Suspense>
  )
}
