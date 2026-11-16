"use client"

import * as React from "react"
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  HelpCircle,
  History,
  Play,
  RefreshCw,
  Terminal,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { dictionaries, type Locale } from "@/lib/i18n"
import type {
  CliName,
  CliStatus,
  CliHealthCheckResult,
} from "@/modules/ai-office-clone/cli-health"

export interface CliHealthPanelProps {
  initialChecks: Record<CliName, CliHealthCheckResult | null>
  locale: Locale
}

interface CliMeta {
  key: CliName
  name: string
  subtitle: string
  expectedVersion: string
}

const CLI_DEFINITIONS: readonly CliMeta[] = [
  {
    key: "claude",
    name: "Claude Code",
    subtitle: "Analyst, Planner, Architect, Release Reviewer",
    expectedVersion: "2.1.319",
  },
  {
    key: "agy",
    name: "Antigravity CLI (agy)",
    subtitle: "Developer, UI Designer, Design System",
    expectedVersion: "1.5.9",
  },
  {
    key: "codex",
    name: "OpenAI Codex",
    subtitle: "QA Engineer, Auditor, Git Manager",
    expectedVersion: "0.167.0",
  },
] as const

interface HistoryItem {
  id: string
  cli: CliName
  kind: "quick" | "smoke"
  binaryPath: string | null
  version: string | null
  expectedVersion: string | null
  authOk: boolean | null
  status: CliStatus
  durationMs: number
  error: string | null
  checkedAt: string
}

export interface PollCliCheckOptions {
  cli: CliName
  kind: "quick" | "smoke"
  preEnqueueTimeMs: number
  baselineCheckedAt?: string | null
  maxAttempts?: number
  pollIntervalMs?: number
  fetchFn?: typeof fetch
}

export interface PollCliCheckResultOutcome {
  ok: boolean
  data?: CliHealthCheckResult
  timeout?: boolean
  error?: string
}

/**
 * Checks whether a candidate result from DB is genuinely newly generated for the current check run.
 * Correlates by check kind and enqueue timestamp.
 * Rejects stale/old records that already existed in DB or have a mismatched check kind.
 */
export function isNewCheckResult(
  candidate: CliHealthCheckResult | null | undefined,
  expectedKind: "quick" | "smoke",
  preEnqueueTimeMs: number,
  baselineCheckedAt?: string | null
): boolean {
  if (!candidate || !candidate.checkedAt) return false
  if (candidate.kind !== expectedKind) return false

  const candidateTimeMs = new Date(candidate.checkedAt).getTime()
  if (isNaN(candidateTimeMs)) return false

  // If there was a baseline checkedAt from an earlier check, candidate must be strictly newer
  if (baselineCheckedAt) {
    const baselineTimeMs = new Date(baselineCheckedAt).getTime()
    if (!isNaN(baselineTimeMs) && candidateTimeMs <= baselineTimeMs) {
      return false
    }
  }

  // Candidate must have been recorded at or after the server pre-enqueue timestamp.
  // Strictly fail closed: no grace window allowing records before enqueue.
  if (candidateTimeMs < preEnqueueTimeMs) {
    return false
  }

  return true
}

/**
 * Polls for the health check result of a CLI until a new record is persisted by the worker
 * or the maximum allowed time is reached.
 * Smoke tests can take up to 45 seconds, so timeout is scaled accordingly (default 60s for smoke, 30s for quick).
 */
export async function pollCliCheckResult({
  cli,
  kind,
  preEnqueueTimeMs,
  baselineCheckedAt,
  maxAttempts = kind === "smoke" ? 60 : 30,
  pollIntervalMs = 1000,
  fetchFn = fetch,
}: PollCliCheckOptions): Promise<PollCliCheckResultOutcome> {
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise((r) => setTimeout(r, pollIntervalMs))
    try {
      const checkRes = await fetchFn(`/api/ai-office-clone/clis/${cli}`)
      const checkBody = await checkRes.json()
      if (checkBody.ok && checkBody.data) {
        const candidate = checkBody.data as CliHealthCheckResult
        if (isNewCheckResult(candidate, kind, preEnqueueTimeMs, baselineCheckedAt)) {
          return { ok: true, data: candidate }
        }
      }
    } catch (err) {
      // Network hiccup during polling: continue next tick
      console.warn(`Polling error for CLI '${cli}':`, err)
    }
  }

  return {
    ok: false,
    timeout: true,
    error: "TIMED_OUT",
  }
}

export function CliHealthPanel({ initialChecks, locale }: CliHealthPanelProps) {
  const t = dictionaries[locale].aiOfficeClone.clis

  const [checks, setChecks] = React.useState<Record<CliName, CliHealthCheckResult | null>>(initialChecks)
  const [loadingCli, setLoadingCli] = React.useState<Record<string, boolean>>({})
  const [cliErrors, setCliErrors] = React.useState<Record<string, string | null>>({})
  const [globalLoading, setGlobalLoading] = React.useState(false)

  // Smoke test confirmation modal state
  const [smokeTargetCli, setSmokeTargetCli] = React.useState<CliName | null>(null)

  // History modal state
  const [historyTargetCli, setHistoryTargetCli] = React.useState<CliName | null>(null)
  const [historyItems, setHistoryItems] = React.useState<HistoryItem[]>([])
  const [historyLoading, setHistoryLoading] = React.useState(false)

  const runCheck = async (cli: CliName, kind: "quick" | "smoke") => {
    setLoadingCli((prev) => ({ ...prev, [`${cli}:${kind}`]: true }))
    setCliErrors((prev) => ({ ...prev, [cli]: null }))
    const baselineCheckedAt = checks[cli]?.checkedAt
    const preEnqueueTimeMs = Date.now()

    try {
      const res = await fetch(`/api/ai-office-clone/clis/${cli}/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      })
      const body = await res.json()
      if (body.ok) {
        if (body.data?.status === "queued") {
          const serverEnqueuedAtMs = body.data?.enqueuedAt
            ? new Date(body.data.enqueuedAt).getTime()
            : preEnqueueTimeMs

          const outcome = await pollCliCheckResult({
            cli,
            kind,
            preEnqueueTimeMs: serverEnqueuedAtMs,
            baselineCheckedAt,
            maxAttempts: kind === "smoke" ? 60 : 30,
            pollIntervalMs: 1000,
          })

          if (outcome.ok && outcome.data) {
            setChecks((prev) => ({ ...prev, [cli]: outcome.data! }))
            setCliErrors((prev) => ({ ...prev, [cli]: null }))
          } else if (outcome.timeout) {
            const timeoutMsg =
              t.checkTimeout || `Kiểm tra ${kind} cho ${cli} đã vượt quá thời gian chờ.`
            setCliErrors((prev) => ({ ...prev, [cli]: timeoutMsg }))
            if (typeof alert !== "undefined") {
              alert(timeoutMsg)
            }
          }
        } else if (body.data) {
          setChecks((prev) => ({ ...prev, [cli]: body.data }))
          setCliErrors((prev) => ({ ...prev, [cli]: null }))
        }
      } else {
        const errorMsg = body.error || "Kiểm tra thất bại"
        setCliErrors((prev) => ({ ...prev, [cli]: errorMsg }))
        if (typeof alert !== "undefined") {
          alert(errorMsg)
        }
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err)
      setCliErrors((prev) => ({ ...prev, [cli]: errorMsg }))
      if (typeof alert !== "undefined") {
        alert(errorMsg)
      }
    } finally {
      setLoadingCli((prev) => ({ ...prev, [`${cli}:${kind}`]: false }))
    }
  }

  const handleCheckAllQuick = async () => {
    setGlobalLoading(true)
    for (const def of CLI_DEFINITIONS) {
      await runCheck(def.key, "quick")
    }
    setGlobalLoading(false)
  }

  const handleConfirmSmoke = async () => {
    if (!smokeTargetCli) return
    const cli = smokeTargetCli
    setSmokeTargetCli(null)
    await runCheck(cli, "smoke")
  }

  const openHistory = async (cli: CliName) => {
    setHistoryTargetCli(cli)
    setHistoryLoading(true)
    try {
      const res = await fetch(`/api/ai-office-clone/clis/${cli}/history?limit=50`)
      const body = await res.json()
      if (body.ok && Array.isArray(body.data)) {
        setHistoryItems(body.data)
      } else {
        setHistoryItems([])
      }
    } catch {
      setHistoryItems([])
    } finally {
      setHistoryLoading(false)
    }
  }

  const renderStatusBadge = (status: CliStatus | undefined, isPending: boolean = false) => {
    if (isPending) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
          <RefreshCw className="size-3.5 animate-spin" />
          {t.checking}
        </span>
      )
    }
    switch (status) {
      case "ok":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-3.5" />
            {t.statusOk}
          </span>
        )
      case "warn":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
            <AlertTriangle className="size-3.5" />
            {t.statusWarn}
          </span>
        )
      case "fail":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
            <AlertCircle className="size-3.5" />
            {t.statusFail}
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
            <HelpCircle className="size-3.5" />
            {t.statusUnknown}
          </span>
        )
    }
  }

  const renderAuthBadge = (authOk: boolean | null | undefined) => {
    if (authOk === true) {
      return (
        <span className="text-emerald-600 dark:text-emerald-400 font-medium text-xs">
          {t.authOk}
        </span>
      )
    }
    if (authOk === false) {
      return (
        <span className="text-rose-600 dark:text-rose-400 font-semibold text-xs">
          {t.authFailed}
        </span>
      )
    }
    return (
      <span className="text-muted-foreground text-xs font-normal">
        {t.authUnknown}
      </span>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border bg-card p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
            <Activity className="size-4 text-primary" />
            {t.title}
          </h2>
          <p className="text-xs text-muted-foreground max-w-2xl">
            {t.description}
          </p>
        </div>
        <Button
          onClick={handleCheckAllQuick}
          disabled={globalLoading}
          variant="outline"
          size="sm"
          className="self-start sm:self-auto shrink-0 gap-2 cursor-pointer"
        >
          <RefreshCw className={`size-3.5 ${globalLoading ? "animate-spin" : ""}`} />
          {globalLoading ? t.checking : t.checkAll}
        </Button>
      </div>

      {/* CLI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {CLI_DEFINITIONS.map((def) => {
          const check = checks[def.key]
          const isQuickLoading = loadingCli[`${def.key}:quick`]
          const isSmokeLoading = loadingCli[`${def.key}:smoke`]
          const isPending = Boolean(isQuickLoading || isSmokeLoading)

          return (
            <Card
              key={def.key}
              className={`flex flex-col justify-between border transition-all ${
                isPending
                  ? "border-blue-500/40 bg-blue-500/[0.01]"
                  : check?.status === "fail"
                  ? "border-rose-500/40 bg-rose-500/[0.01]"
                  : check?.status === "warn"
                  ? "border-amber-500/40 bg-amber-500/[0.01]"
                  : "border-border"
              }`}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col gap-1 min-w-0">
                    <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
                      <Terminal className="size-4 text-primary shrink-0" />
                      <span className="truncate">{def.name}</span>
                    </CardTitle>
                    <CardDescription className="text-xs truncate">
                      {def.subtitle}
                    </CardDescription>
                  </div>
                  {renderStatusBadge(check?.status, isPending)}
                </div>
              </CardHeader>

              <CardContent className="flex flex-col gap-3 text-xs pt-1">
                {/* Panel error / Timeout notice */}
                {cliErrors[def.key] && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-300 break-words flex gap-2 items-start">
                    <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                    <span className="flex-1">{cliErrors[def.key]}</span>
                  </div>
                )}

                {/* Versions */}
                <div className="rounded-lg border bg-muted/30 p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{t.expectedVersion}:</span>
                    <span className="font-mono font-medium text-foreground">
                      {def.expectedVersion}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{t.detectedVersion}:</span>
                    <span
                      className={`font-mono font-medium ${
                        !check?.version
                          ? "text-muted-foreground"
                          : check.version === def.expectedVersion
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {check?.version || "—"}
                    </span>
                  </div>
                </div>

                {/* Auth status & Binary path */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Xác thực (Auth):</span>
                    {renderAuthBadge(check?.authOk)}
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-muted-foreground">{t.binaryPath}:</span>
                    <span
                      className="font-mono text-[11px] text-foreground/80 break-all bg-muted/40 p-1.5 rounded border border-border/60"
                      title={check?.binaryPath || undefined}
                    >
                      {check?.binaryPath || "Chưa phát hiện binary"}
                    </span>
                  </div>
                </div>

                {/* Duration & Last Checked */}
                {check && (
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground border-t pt-2 mt-1">
                    <span className="flex items-center gap-1">
                      <Clock className="size-3" />
                      {check.durationMs}ms
                    </span>
                    <span>
                      {new Date(check.checkedAt).toLocaleTimeString(
                        locale === "vi" ? "vi-VN" : "en-US",
                        { hour: "2-digit", minute: "2-digit", second: "2-digit" }
                      )}
                    </span>
                  </div>
                )}

                {/* Error message */}
                {check?.error && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-700 dark:text-rose-300 break-words flex gap-2">
                    <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400" />
                    <span className="flex-1">{check.error}</span>
                  </div>
                )}
              </CardContent>

              <CardFooter className="flex flex-col gap-2 pt-3 border-t">
                <div className="grid grid-cols-2 gap-2 w-full">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => runCheck(def.key, "quick")}
                    disabled={isQuickLoading || isSmokeLoading}
                    className="text-xs gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`size-3 ${isQuickLoading ? "animate-spin" : ""}`} />
                    {isQuickLoading ? t.checking : "Kiểm tra"}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSmokeTargetCli(def.key)}
                    disabled={isQuickLoading || isSmokeLoading}
                    className="text-xs gap-1.5 cursor-pointer text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
                  >
                    <Flame className={`size-3 ${isSmokeLoading ? "animate-pulse text-amber-500" : ""}`} />
                    {isSmokeLoading ? "Chạy thử…" : "Chạy thử"}
                  </Button>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openHistory(def.key)}
                  className="w-full text-[11px] text-muted-foreground hover:text-foreground gap-1.5 h-7 cursor-pointer"
                >
                  <History className="size-3" />
                  {t.historyTitle}
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>

      {/* Confirmation Dialog for Smoke Test */}
      <Dialog
        open={smokeTargetCli !== null}
        onOpenChange={(open) => {
          if (!open) setSmokeTargetCli(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="size-5" />
              {t.smokeConfirmTitle}
            </DialogTitle>
            <DialogDescription className="text-xs pt-2">
              {t.smokeConfirmDesc}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border bg-muted/40 p-3 text-xs text-foreground/80 flex flex-col gap-1">
            <span className="font-semibold">
              CLI mục tiêu:{" "}
              {smokeTargetCli
                ? CLI_DEFINITIONS.find((d) => d.key === smokeTargetCli)?.name
                : ""}
            </span>
            <span className="text-muted-foreground text-[11px]">
              Timeout kiểm tra tối đa 45 giây. Mọi secret, token và log nhạy cảm sẽ được tự động che giấu (redaction).
            </span>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSmokeTargetCli(null)}
              className="cursor-pointer"
            >
              Hủy
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleConfirmSmoke}
              className="bg-amber-600 hover:bg-amber-700 text-white cursor-pointer gap-1.5"
            >
              <Play className="size-3.5" />
              Bắt đầu chạy thử
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Check History Dialog */}
      <Dialog
        open={historyTargetCli !== null}
        onOpenChange={(open) => {
          if (!open) {
            setHistoryTargetCli(null)
            setHistoryItems([])
          }
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader className="shrink-0">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <History className="size-4 text-primary" />
                Lịch sử kiểm tra CLI:{" "}
                {historyTargetCli
                  ? CLI_DEFINITIONS.find((d) => d.key === historyTargetCli)?.name
                  : ""}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs">
              Giữ tối đa 50 lần kiểm gần nhất theo nguyên tắc lưu trữ hệ thống.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-2 my-2">
            {historyLoading ? (
              <div className="py-12 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                <RefreshCw className="size-4 animate-spin text-primary" />
                Đang tải lịch sử…
              </div>
            ) : historyItems.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted-foreground">
                {t.historyEmpty}
              </div>
            ) : (
              historyItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border bg-card p-3 text-xs flex flex-col gap-1.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold uppercase tracking-wider text-[10px] text-muted-foreground px-1.5 py-0.5 rounded bg-muted">
                        {item.kind}
                      </span>
                      {renderStatusBadge(item.status)}
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(item.checkedAt).toLocaleString(
                        locale === "vi" ? "vi-VN" : "en-US"
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] pt-1 border-t text-muted-foreground">
                    <div>
                      Phiên bản:{" "}
                      <span className="font-mono text-foreground font-medium">
                        {item.version || "—"}
                      </span>
                    </div>
                    <div>
                      Thời gian:{" "}
                      <span className="font-medium text-foreground">
                        {item.durationMs}ms
                      </span>
                    </div>
                    <div>
                      Auth: {renderAuthBadge(item.authOk)}
                    </div>
                    <div className="truncate" title={item.binaryPath || ""}>
                      Binary:{" "}
                      <span className="font-mono text-foreground text-[10px]">
                        {item.binaryPath || "—"}
                      </span>
                    </div>
                  </div>

                  {item.error && (
                    <div className="mt-1 rounded bg-rose-500/10 border border-rose-500/20 p-2 text-[11px] text-rose-700 dark:text-rose-300">
                      {item.error}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <DialogFooter className="shrink-0 pt-2 border-t">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setHistoryTargetCli(null)
                setHistoryItems([])
              }}
              className="cursor-pointer"
            >
              {t.close}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
