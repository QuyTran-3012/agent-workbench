"use client"

import * as React from "react"
import { RefreshCw } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { Locale } from "@/lib/i18n"
import type { CliUsageResult, UsageCli, UsageWindow } from "@/modules/ai-office/cli-usage"

const USAGE_TEXT = {
  vi: {
    title: "Hạn mức sử dụng",
    description: "Phần trăm đã dùng của cửa sổ 5 giờ và cửa sổ tuần của từng CLI.",
    refresh: "Làm mới",
    refreshing: "Đang đọc...",
    fiveHour: "5 giờ",
    week: "Tuần",
    used: "đã dùng",
    resets: "reset",
    never: "Chưa đọc lần nào. Bấm Làm mới.",
    checked: "Cập nhật",
    queueError: "Không gửi được yêu cầu làm mới.",
    timeout: "Worker chưa trả kết quả. Kiểm tra worker AI Office.",
  },
  en: {
    title: "Usage limits",
    description: "Percent used of the 5-hour and weekly windows for each CLI.",
    refresh: "Refresh",
    refreshing: "Reading...",
    fiveHour: "5 hours",
    week: "Week",
    used: "used",
    resets: "resets",
    never: "Not read yet. Press Refresh.",
    checked: "Updated",
    queueError: "Could not queue the refresh.",
    timeout: "The worker did not answer. Check the AI Office worker.",
  },
} as const

const CLI_NAMES: Record<UsageCli, string> = {
  claude: "Claude Code",
  agy: "Antigravity (agy)",
  codex: "OpenAI Codex",
}
const CLI_ORDER: readonly UsageCli[] = ["claude", "agy", "codex"]
const STALE_MS = 10 * 60 * 1000

export type CliUsageMap = Record<UsageCli, CliUsageResult | null>

export function usageBarColor(percent: number): string {
  if (percent >= 90) return "bg-red-500"
  if (percent >= 70) return "bg-amber-500"
  return "bg-emerald-500"
}

function formatReset(w: UsageWindow, locale: Locale): string | null {
  if (w.resetsAt) {
    const d = new Date(w.resetsAt)
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString(locale === "en" ? "en-GB" : "vi-VN", {
        hour12: false,
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    }
  }
  return w.resetsText
}

export function UsageBar({ window: w, locale }: { window: UsageWindow; locale: Locale }) {
  const tx = USAGE_TEXT[locale === "en" ? "en" : "vi"]
  const reset = formatReset(w, locale)
  const label = `${w.key === "5h" ? tx.fiveHour : tx.week}${w.group ? ` · ${w.group}` : ""}`
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {w.usedPercent}% {tx.used}
          {reset ? ` · ${tx.resets} ${reset}` : ""}
        </span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={w.usedPercent}
      >
        <div
          className={`h-full rounded-full ${usageBarColor(w.usedPercent)}`}
          style={{ width: `${Math.min(100, Math.max(0, w.usedPercent))}%` }}
        />
      </div>
    </div>
  )
}

export function CliUsagePanel({
  initialUsage,
  locale,
}: {
  initialUsage: CliUsageMap
  locale: Locale
}) {
  const tx = USAGE_TEXT[locale === "en" ? "en" : "vi"]
  const [usage, setUsage] = React.useState<CliUsageMap>(initialUsage)
  const [busy, setBusy] = React.useState(false)
  const [message, setMessage] = React.useState<string | null>(null)

  const newest = (m: CliUsageMap) =>
    Math.max(0, ...CLI_ORDER.map((c) => (m[c] ? new Date(m[c]!.checkedAt).getTime() : 0)))

  const refresh = React.useCallback(async () => {
    setBusy(true)
    setMessage(null)
    const before = newest(usage)
    try {
      const res = await fetch("/api/ai-office/clis/usage", { method: "POST" })
      if (!res.ok && res.status !== 409) {
        setMessage(tx.queueError)
        return
      }
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 2000))
        const poll = await fetch("/api/ai-office/clis/usage")
        if (!poll.ok) continue
        const body = (await poll.json()) as { data?: CliUsageMap }
        if (body.data && newest(body.data) > before) {
          setUsage(body.data)
          return
        }
      }
      setMessage(tx.timeout)
    } catch {
      setMessage(tx.queueError)
    } finally {
      setBusy(false)
    }
     
  }, [usage, tx.queueError, tx.timeout])

  React.useEffect(() => {
    if (Date.now() - newest(initialUsage) <= STALE_MS) return
    const timer = setTimeout(() => void refresh(), 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle>{tx.title}</CardTitle>
          <CardDescription>{tx.description}</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={busy}>
          <RefreshCw className={`size-3.5 ${busy ? "animate-spin" : ""}`} />
          {busy ? tx.refreshing : tx.refresh}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {message ? <p className="text-xs text-destructive">{message}</p> : null}
        <div className="grid gap-4 md:grid-cols-3">
          {CLI_ORDER.map((cli) => {
            const row = usage[cli]
            return (
              <div key={cli} className="flex flex-col gap-3 rounded-lg border p-3" data-cli={cli}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold">{CLI_NAMES[cli]}</span>
                  {row ? (
                    <span className="text-[11px] text-muted-foreground">
                      {tx.checked} {new Date(row.checkedAt).toLocaleTimeString(locale === "en" ? "en-GB" : "vi-VN", { hour12: false, hour: "2-digit", minute: "2-digit" })}
                    </span>
                  ) : null}
                </div>
                {!row ? (
                  <p className="text-xs text-muted-foreground">{tx.never}</p>
                ) : row.error && row.windows.length === 0 ? (
                  <p className="text-xs text-destructive [overflow-wrap:anywhere]">{row.error}</p>
                ) : (
                  row.windows.map((w, i) => (
                    <UsageBar key={`${w.key}-${w.group ?? ""}-${i}`} window={w} locale={locale} />
                  ))
                )}
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
