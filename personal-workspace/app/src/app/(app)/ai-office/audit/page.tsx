import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, History, Shield, Workflow } from "lucide-react"

import { isAdmin } from "@/modules/access/is-admin"
import { requireUser } from "@/server/session"
import { listAuditLogs } from "@/modules/ai-office/audit"
import { prisma } from "@/server/db"
import { describeAuditEntry, sanitizeAuditData } from "@/modules/ai-office/audit-format"
import { shortId, taskDisplayName } from "@/modules/ai-office/display-name"

interface AiOfficeAuditPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

export default async function AiOfficeAuditPage(props: AiOfficeAuditPageProps) {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const resolvedParams = await props.searchParams
  const actionParam =
    typeof resolvedParams?.action === "string" ? resolvedParams.action.trim() : undefined
  const actorParam =
    typeof resolvedParams?.actor === "string" ? resolvedParams.actor.trim() : undefined

  const action = actionParam || undefined
  const actor = actorParam || undefined

  const logs = await listAuditLogs({
    action,
    actor,
    limit: 100,
  })

  // Resolve target entity ids (tasks, plans, requests) to display names in batched queries
  const targetIds = Array.from(
    new Set(logs.map((l) => l.target).filter((t): t is string => Boolean(t)))
  )

  const [matchingTasks, matchingPlans, matchingRequests] =
    targetIds.length > 0
      ? await Promise.all([
          prisma.aiOfficeTask.findMany({
            where: { id: { in: targetIds } },
            select: { id: true, key: true, title: true },
          }),
          prisma.aiOfficePlan.findMany({
            where: { id: { in: targetIds } },
            select: { id: true, planVersion: true, request: { select: { title: true } } },
          }),
          prisma.aiOfficeRequest.findMany({
            where: { id: { in: targetIds } },
            select: { id: true, title: true },
          }),
        ])
      : [[], [], []]

  const targetNameMap = new Map<string, string>()
  for (const t of matchingTasks) {
    targetNameMap.set(t.id, taskDisplayName(t))
  }
  for (const p of matchingPlans) {
    const label = p.request?.title
      ? `${p.request.title} (v${p.planVersion})`
      : `Plan v${p.planVersion}`
    targetNameMap.set(p.id, label)
  }
  for (const r of matchingRequests) {
    if (r.title) {
      targetNameMap.set(r.id, r.title)
    }
  }

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 overflow-auto p-4 md:p-6">
      {/* Breadcrumb & Navigation */}
      <header className="flex flex-col gap-2">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link
            href="/ai-office"
            className="flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <Workflow className="size-3.5" />
            AI Office
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="flex items-center gap-1 font-medium text-foreground">
            <History className="size-3.5" />
            Nhật ký kiểm toán
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Shield className="size-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Nhật ký kiểm toán
            </h1>
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Ghi lại mọi hoạt động bất biến (approve, start, push, deploy, maintenance) trong hệ thống.
          </p>
        </div>
      </header>

      {/* Filter Form */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4 text-card-foreground">
        <form method="GET" action="/ai-office/audit" className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="action" className="text-xs font-medium text-muted-foreground">
              Hành động:
            </label>
            <input
              id="action"
              name="action"
              type="text"
              defaultValue={action ?? ""}
              placeholder="vd: task.start"
              className="h-8 w-44 rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="actor" className="text-xs font-medium text-muted-foreground">
              Tác nhân:
            </label>
            <input
              id="actor"
              name="actor"
              type="text"
              defaultValue={actor ?? ""}
              placeholder="vd: admin"
              className="h-8 w-36 rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
            />
          </div>

          <button
            type="submit"
            className="inline-flex h-8 items-center justify-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Lọc
          </button>

          <Link
            href="/ai-office/audit"
            className="text-xs text-muted-foreground transition-colors hover:text-foreground underline underline-offset-4"
          >
            Bỏ lọc
          </Link>
        </form>
      </div>

      {/* Logs Table */}
      <div className="flex flex-col gap-4">
        <div className="rounded-md border bg-card w-full max-w-full overflow-hidden">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left text-sm border-collapse min-w-[700px]">
              <thead className="border-b bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Thời gian</th>
                  <th className="px-4 py-3 whitespace-nowrap">Tác nhân</th>
                  <th className="px-4 py-3 whitespace-nowrap">Hành động</th>
                  <th className="px-4 py-3 whitespace-nowrap">Mục tiêu</th>
                  <th className="px-4 py-3">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-muted-foreground">
                      Chưa có bản ghi kiểm toán nào.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const resolvedTarget = log.target ? targetNameMap.get(log.target) : undefined
                    const shortTarget = log.target ? shortId(log.target) : undefined
                    const sentence = describeAuditEntry({
                      action: log.action,
                      target: log.target,
                      before: log.before,
                      after: log.after,
                    })
                    const rawPayload = sanitizeAuditData(log.after ?? log.before)

                    return (
                      <tr key={log.id} className="hover:bg-muted/30 transition-colors">
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground font-mono">
                          {new Date(log.createdAt).toLocaleString("vi-VN")}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                          <span className="inline-flex items-center rounded-md bg-secondary/80 px-2 py-0.5 text-xs">
                            {log.actor}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="font-mono text-xs font-semibold text-primary">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground whitespace-nowrap min-w-0">
                          {resolvedTarget ? (
                            <span
                              className="font-bold text-indigo-600 dark:text-indigo-400"
                              title={log.target}
                            >
                              {resolvedTarget}
                            </span>
                          ) : log.target ? (
                            <span title={log.target} className="truncate">
                              {shortTarget}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs min-w-0 break-words">
                          <p className="text-xs text-foreground mb-1 break-words">{sentence}</p>
                          {rawPayload ? (
                            <details className="text-[11px] text-muted-foreground mt-1">
                              <summary className="cursor-pointer hover:text-foreground">
                                JSON
                              </summary>
                              <pre className="mt-1 max-h-48 max-w-md overflow-auto rounded bg-muted p-2 font-mono text-[11px] text-muted-foreground whitespace-pre-wrap break-all">
                                {JSON.stringify(rawPayload, null, 2)}
                              </pre>
                            </details>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  )
}
