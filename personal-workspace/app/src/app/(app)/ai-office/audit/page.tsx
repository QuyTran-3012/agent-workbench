import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, History, Shield, Workflow } from "lucide-react"

import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { requireUser } from "@/server/session"
import { listAuditLogs } from "@/modules/ai-office/audit"
import { prisma } from "@/server/db"
import { describeAuditEntry, sanitizeAuditData } from "@/modules/ai-office/audit-format"
import { shortId, taskDisplayName } from "@/modules/ai-office/display-name"
import {
  collectAuditDetailEntityIds,
  formatAuditKeyValueLines,
  resolveAuditDetailLines,
} from "./audit-details"

type TargetEntityType = "task" | "plan" | "request" | "project"

function parseDateBoundary(value: string | undefined, endOfDay: boolean): Date | undefined {
  if (!value) return undefined
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`)
  }
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? undefined : new Date(parsed)
}

interface AiOfficeAuditPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

export default async function AiOfficeAuditPage(props?: AiOfficeAuditPageProps) {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const t = dictionaries[locale]
  const auditLabels = t.aiOffice.audit
  const dateInputLang = locale === "vi" ? "vi-VN" : "en-US"

  const actionTypeOptions = [
    { value: "", label: auditLabels.actionTypes.all },
    { value: "task", label: auditLabels.actionTypes.task },
    { value: "plan", label: auditLabels.actionTypes.plan },
    { value: "request", label: auditLabels.actionTypes.request },
    { value: "project", label: auditLabels.actionTypes.project },
    { value: "design", label: auditLabels.actionTypes.design },
    { value: "push", label: auditLabels.actionTypes.push },
    { value: "release", label: auditLabels.actionTypes.release },
    { value: "agent_profile", label: auditLabels.actionTypes.agent_profile },
    { value: "telegram", label: auditLabels.actionTypes.telegram },
    { value: "maintenance", label: auditLabels.actionTypes.maintenance },
  ] as const

  const targetTypeOptions = [
    { value: "", label: auditLabels.targetTypes.all },
    { value: "task", label: auditLabels.targetTypes.task },
    { value: "plan", label: auditLabels.targetTypes.plan },
    { value: "request", label: auditLabels.targetTypes.request },
    { value: "project", label: auditLabels.targetTypes.project },
    { value: "other", label: auditLabels.targetTypes.other },
  ] as const

  const resolvedParams = props?.searchParams ? await props.searchParams : undefined
  const getParam = (key: string) => {
    const val = resolvedParams?.[key]
    return typeof val === "string" ? val.trim() || undefined : undefined
  }

  const action = getParam("action")
  const actionType = getParam("actionType")
  const actor = getParam("actor")
  const targetType = getParam("targetType")
  const fromParam = getParam("from")
  const toParam = getParam("to")
  const showState = getParam("showState") === "1"
  // A person who types the action name wants those rows, so the checkbox is not required
  const includeState = showState || action === "task.state_changed"

  const fromDate = parseDateBoundary(fromParam, false)
  const toDate = parseDateBoundary(toParam, true)

  const rawLogs = await listAuditLogs({
    action,
    actor,
    from: fromDate,
    to: toDate,
    limit: actionType || targetType || !includeState ? 300 : 100,
  })

  const candidateLogs = includeState
    ? rawLogs
    : rawLogs.filter((log) => log.action !== "task.state_changed")

  // Pre-format detail lines to collect entity IDs (taskId, planId, requestId, projectId)
  // alongside target IDs so each entity type is queried in ONE batched lookup.
  const rawDetailLinesByLogId = new Map(
    candidateLogs.map((log) => [
      log.id,
      formatAuditKeyValueLines(sanitizeAuditData(log.after ?? log.before)),
    ])
  )
  const detailEntityIds = collectAuditDetailEntityIds(Array.from(rawDetailLinesByLogId.values()))

  const targetIds = Array.from(
    new Set(candidateLogs.map((l) => l.target).filter((t): t is string => Boolean(t)))
  )
  const taskQueryIds = Array.from(new Set([...targetIds, ...detailEntityIds.taskIds]))
  const planQueryIds = Array.from(new Set([...targetIds, ...detailEntityIds.planIds]))
  const requestQueryIds = Array.from(new Set([...targetIds, ...detailEntityIds.requestIds]))
  const projectQueryIds = Array.from(new Set([...targetIds, ...detailEntityIds.projectIds]))

  const [matchingTasks, matchingPlans, matchingRequests, matchingProjects] = await Promise.all([
    taskQueryIds.length > 0
      ? prisma.aiOfficeTask.findMany({
          where: { id: { in: taskQueryIds } },
          select: { id: true, key: true, title: true },
        })
      : [],
    planQueryIds.length > 0
      ? prisma.aiOfficePlan.findMany({
          where: { id: { in: planQueryIds } },
          select: { id: true, planVersion: true, request: { select: { title: true } } },
        })
      : [],
    requestQueryIds.length > 0
      ? prisma.aiOfficeRequest.findMany({
          where: { id: { in: requestQueryIds } },
          select: { id: true, title: true },
        })
      : [],
    projectQueryIds.length > 0
      ? prisma.aiOfficeProject.findMany({
          where: { id: { in: projectQueryIds } },
          select: { id: true, key: true, name: true },
        })
      : [],
  ])

  const targetNameMap = new Map<string, string>()
  const targetTypeMap = new Map<string, TargetEntityType>()
  for (const t of matchingTasks) {
    targetNameMap.set(t.id, taskDisplayName(t))
    targetTypeMap.set(t.id, "task")
  }
  for (const p of matchingPlans) {
    const label = p.request?.title
      ? `${p.request.title} (v${p.planVersion})`
      : `Plan v${p.planVersion}`
    targetNameMap.set(p.id, label)
    targetTypeMap.set(p.id, "plan")
  }
  for (const r of matchingRequests) {
    if (r.title) {
      targetNameMap.set(r.id, r.title)
    }
    targetTypeMap.set(r.id, "request")
  }
  for (const prj of matchingProjects) {
    targetNameMap.set(prj.id, prj.name ? `${prj.key}: ${prj.name}` : prj.key)
    targetTypeMap.set(prj.id, "project")
  }

  const logs = candidateLogs
    .filter((log) => {
      if (actionType) {
        if (actionType === "maintenance") {
          if (
            !log.action.startsWith("maintenance.") &&
            !log.action.startsWith("skills.") &&
            log.action !== "retention_dry_run"
          ) {
            return false
          }
        } else if (!log.action.startsWith(`${actionType}.`) && log.action !== actionType) {
          return false
        }
      }
      if (targetType) {
        const resolvedType = log.target ? targetTypeMap.get(log.target) : undefined
        if (targetType === "other") {
          if (resolvedType !== undefined) return false
        } else if (resolvedType !== targetType) {
          return false
        }
      }
      return true
    })
    .slice(0, 100)

  const actorIds = Array.from(new Set(logs.map((l) => l.actor).filter(Boolean)))
  const matchingUsers =
    actorIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, name: true },
        })
      : []
  const actorNameMap = new Map<string, string>()
  for (const u of matchingUsers) {
    if (u.name?.trim()) {
      actorNameMap.set(u.id, u.name.trim())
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
            {t.nav.aiOffice}
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="flex items-center gap-1 font-medium text-foreground">
            <History className="size-3.5" />
            {auditLabels.title}
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Shield className="size-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {auditLabels.title}
            </h1>
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">
            {auditLabels.description}
          </p>
        </div>
      </header>

      {/* Filter Form */}
      <div className="rounded-xl border bg-card p-4 text-card-foreground">
        <form
          key={`${actor ?? ""}|${actionType ?? ""}|${action ?? ""}|${targetType ?? ""}|${fromParam ?? ""}|${toParam ?? ""}|${showState ? "1" : "0"}`}
          method="GET"
          action="/ai-office/audit"
          className="flex flex-wrap items-end gap-3"
        >
          <div className="flex flex-col gap-1 w-full sm:w-auto">
            <label htmlFor="actor" className="text-xs font-medium text-muted-foreground">
              {auditLabels.actorLabel}
            </label>
            <input
              id="actor"
              name="actor"
              type="text"
              defaultValue={actor ?? ""}
              placeholder={auditLabels.actorPlaceholder}
              className="h-8 w-full sm:w-32 rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
            />
          </div>

          <div className="flex flex-col gap-1 w-full sm:w-auto">
            <label htmlFor="actionType" className="text-xs font-medium text-muted-foreground">
              {auditLabels.actionTypeLabel}
            </label>
            <select
              id="actionType"
              name="actionType"
              defaultValue={actionType ?? ""}
              className="h-8 w-full sm:w-44 rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring dark:[color-scheme:dark] [color-scheme:light]"
            >
              {actionTypeOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1 w-full sm:w-auto">
            <label htmlFor="action" className="text-xs font-medium text-muted-foreground">
              {auditLabels.actionLabel}
            </label>
            <input
              id="action"
              name="action"
              type="text"
              defaultValue={action ?? ""}
              placeholder={auditLabels.actionPlaceholder}
              className="h-8 w-full sm:w-36 rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
            />
          </div>

          <div className="flex flex-col gap-1 w-full sm:w-auto">
            <label htmlFor="targetType" className="text-xs font-medium text-muted-foreground">
              {auditLabels.targetTypeLabel}
            </label>
            <select
              id="targetType"
              name="targetType"
              defaultValue={targetType ?? ""}
              className="h-8 w-full sm:w-36 rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring dark:[color-scheme:dark] [color-scheme:light]"
            >
              {targetTypeOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1 w-full sm:w-auto">
            <label htmlFor="from" className="text-xs font-medium text-muted-foreground">
              {auditLabels.fromLabel}
            </label>
            <input
              id="from"
              name="from"
              type="date"
              lang={dateInputLang}
              defaultValue={fromParam ?? ""}
              className="h-8 w-full sm:w-36 rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring dark:[color-scheme:dark] [color-scheme:light]"
            />
          </div>

          <div className="flex flex-col gap-1 w-full sm:w-auto">
            <label htmlFor="to" className="text-xs font-medium text-muted-foreground">
              {auditLabels.toLabel}
            </label>
            <input
              id="to"
              name="to"
              type="date"
              lang={dateInputLang}
              defaultValue={toParam ?? ""}
              className="h-8 w-full sm:w-36 rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring dark:[color-scheme:dark] [color-scheme:light]"
            />
          </div>

          <div className="flex h-8 items-center gap-2">
            <input
              id="showState"
              name="showState"
              type="checkbox"
              value="1"
              defaultChecked={showState}
              className="size-4 rounded border border-input accent-primary focus:outline-hidden focus:ring-1 focus:ring-ring"
            />
            <label
              htmlFor="showState"
              className="cursor-pointer select-none text-xs font-medium text-foreground"
            >
              {auditLabels.showStateLabel}
            </label>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="inline-flex h-8 items-center justify-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {auditLabels.filterBtn}
            </button>

            <Link
              href="/ai-office/audit"
              className="text-xs text-muted-foreground transition-colors hover:text-foreground underline underline-offset-4"
            >
              {auditLabels.clearFilterBtn}
            </Link>
          </div>
        </form>
      </div>

      {/* Logs Table */}
      <div className="flex flex-col gap-4">
        <div className="rounded-md border bg-card w-full max-w-full overflow-hidden">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left text-sm border-collapse min-w-[700px]">
              <thead className="border-b bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">{auditLabels.colTime}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{auditLabels.colActor}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{auditLabels.colAction}</th>
                  <th className="px-4 py-3 whitespace-nowrap">{auditLabels.colTarget}</th>
                  <th className="px-4 py-3">{auditLabels.colDetails}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-muted-foreground">
                      {auditLabels.empty}
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const resolvedTarget = log.target ? targetNameMap.get(log.target) : undefined
                    const shortTarget = log.target ? shortId(log.target) : undefined
                    const actorDisplay = actorNameMap.get(log.actor) ?? log.actor
                    const sentence = describeAuditEntry(
                      {
                        action: log.action,
                        target: log.target,
                        before: log.before,
                        after: log.after,
                      },
                      locale
                    )
                    const rawDetailLines =
                      rawDetailLinesByLogId.get(log.id) ??
                      formatAuditKeyValueLines(sanitizeAuditData(log.after ?? log.before))
                    const detailLines = resolveAuditDetailLines(rawDetailLines, targetNameMap)
                    const previewLines = detailLines.slice(0, 3)
                    const remainingLines = detailLines.slice(3)

                    return (
                      <tr key={log.id} className="hover:bg-muted/30 transition-colors align-top">
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground font-mono">
                          {new Date(log.createdAt).toLocaleString(dateInputLang)}
                        </td>
                        <td className="px-4 py-3 font-medium text-foreground max-w-[220px] min-w-0">
                          <span
                            className="inline-flex max-w-full items-center rounded-md bg-secondary/80 px-2 py-0.5 text-xs break-words [overflow-wrap:anywhere]"
                            title={log.actor}
                          >
                            {actorDisplay}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="font-mono text-xs font-semibold text-primary">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground max-w-[240px] min-w-0 break-words [overflow-wrap:anywhere]">
                          {resolvedTarget ? (
                            <span
                              className="font-bold text-indigo-600 dark:text-indigo-400"
                              title={log.target}
                            >
                              {resolvedTarget}
                            </span>
                          ) : log.target ? (
                            <span title={log.target}>
                              {shortTarget}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs min-w-0 max-w-md break-words [overflow-wrap:anywhere]">
                          <p className="text-xs text-foreground mb-1 break-words">{sentence}</p>
                          {detailLines.length > 0 ? (
                            <div className="mt-1 space-y-0.5 text-[11px]">
                              {previewLines.map((line) => (
                                <div key={line.key} className="flex flex-wrap gap-x-1.5">
                                  <span className="font-medium text-muted-foreground">
                                    {line.key}:
                                  </span>
                                  <span
                                    className="font-mono text-foreground [overflow-wrap:anywhere]"
                                    title={line.rawValue}
                                  >
                                    {line.value}
                                  </span>
                                </div>
                              ))}
                              {remainingLines.length > 0 && (
                                <details className="pt-0.5 text-muted-foreground">
                                  <summary className="cursor-pointer hover:text-foreground">
                                    {auditLabels.showMoreFields.replace(
                                      "{count}",
                                      String(remainingLines.length)
                                    )}
                                  </summary>
                                  <div className="mt-1 space-y-0.5 border-l-2 border-border pl-2">
                                    {remainingLines.map((line) => (
                                      <div key={line.key} className="flex flex-wrap gap-x-1.5">
                                        <span className="font-medium text-muted-foreground">
                                          {line.key}:
                                        </span>
                                        <span
                                          className="font-mono text-foreground [overflow-wrap:anywhere]"
                                          title={line.rawValue}
                                        >
                                          {line.value}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </details>
                              )}
                            </div>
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
