import "server-only"

import { notFound } from "next/navigation"

import { getLocale } from "@/lib/get-locale"
import { isAdmin } from "@/modules/access/is-admin"
import { currentReleaseDigest, deployConfigured } from "@/modules/ai-office-clone/deploy"
import { prisma } from "@/server/db"
import { requireUser } from "@/server/session"
import { ReleasePanel, type ReleaseRow } from "@/components/ai-office-clone/release-panel"

export default async function AiOfficeCloneReleasesPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()
  const locale = (await getLocale()) === "vi" ? "vi" : "en"

  const rows = await prisma.aiOfficeCloneRelease.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { task: { include: { project: true } } },
  })
  const releases: ReleaseRow[] = rows.map((r) => {
    const raw = r.task.project.deployConfig
    const cur = currentReleaseDigest(r, raw)
    return {
      id: r.id,
      taskId: r.taskId,
      sha: r.sha,
      target: r.target,
      state: r.state,
      digest: cur.digest,
      fresh: cur.fresh,
      configured: deployConfigured(raw, r.target as "staging" | "production"),
    }
  })

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 overflow-auto p-4 md:p-6">
      <h1 className="text-2xl font-bold tracking-tight">Releases</h1>
      <ReleasePanel releases={releases} locale={locale} />
    </section>
  )
}
