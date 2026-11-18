import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, History, Shield, Workflow } from "lucide-react"

import { getLocale } from "@/lib/get-locale"
import { isAdmin } from "@/modules/access/is-admin"
import { requireUser } from "@/server/session"
import { listAuditLogs } from "@/modules/ai-office-clone/audit"

export default async function AiOfficeCloneAuditPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = (await getLocale()) === "vi" ? "vi" : "en"
  const logs = await listAuditLogs({ limit: 100 })

  const isVi = locale === "vi"

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 overflow-auto p-4 md:p-6">
      {/* Breadcrumb & Navigation */}
      <header className="flex flex-col gap-2">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link
            href="/ai-office-clone"
            className="flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <Workflow className="size-3.5" />
            AI Office
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="flex items-center gap-1 font-medium text-foreground">
            <History className="size-3.5" />
            {isVi ? "Nhật ký kiểm toán" : "Audit Logs"}
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Shield className="size-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {isVi ? "Nhật ký kiểm toán" : "Audit Trail"}
            </h1>
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">
            {isVi
              ? "Ghi lại mọi hoạt động bất biến (approve, start, push, deploy, maintenance) trong hệ thống."
              : "Append-only immutable audit trail for all operations (approve, start, push, deploy, maintenance)."}
          </p>
        </div>
      </header>

      {/* Logs Table */}
      <div className="flex flex-col gap-4">
        <div className="rounded-md border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">{isVi ? "Thời gian" : "Timestamp"}</th>
                  <th className="px-4 py-3">{isVi ? "Tác nhân" : "Actor"}</th>
                  <th className="px-4 py-3">{isVi ? "Hành động" : "Action"}</th>
                  <th className="px-4 py-3">{isVi ? "Mục tiêu" : "Target"}</th>
                  <th className="px-4 py-3">{isVi ? "Chi tiết" : "Details"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-muted-foreground">
                      {isVi ? "Chưa có bản ghi kiểm toán nào." : "No audit entries recorded yet."}
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-muted/30 transition-colors">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground font-mono">
                        {new Date(log.createdAt).toLocaleString(isVi ? "vi-VN" : "en-US")}
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">
                        <span className="inline-flex items-center rounded-md bg-secondary/80 px-2 py-0.5 text-xs">
                          {log.actor}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs font-semibold text-primary">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground max-w-[150px] truncate">
                        {log.target}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {log.after ? (
                          <pre className="max-h-24 max-w-md overflow-auto rounded bg-muted p-2 font-mono text-[11px] text-muted-foreground">
                            {JSON.stringify(log.after, null, 2)}
                          </pre>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  )
}
