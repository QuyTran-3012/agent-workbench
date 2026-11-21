"use client"

import * as React from "react"
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Loader2,
  RefreshCw,
  Terminal,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Dictionary } from "@/lib/i18n"
import { DEFAULT_LOG_LINES, LOG_LINE_OPTIONS } from "@/modules/runtime-ops/registry"
import type { CommandView, ServiceDef } from "@/modules/runtime-ops/types"

export interface RuntimeLogDialogProps {
  service: ServiceDef | null
  open: boolean
  onOpenChange: (open: boolean) => void
  labels: Dictionary["aiOffice"]["runtime"]["logsDialog"]
}

export function RuntimeLogDialog({
  service,
  open,
  onOpenChange,
  labels,
}: RuntimeLogDialogProps) {
  const [lines, setLines] = React.useState<number>(DEFAULT_LOG_LINES)
  const [isLoading, setIsLoading] = React.useState(false)
  const [output, setOutput] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)

  const activePollRef = React.useRef<{
    timerId: NodeJS.Timeout | null
    cancelled: boolean
  }>({ timerId: null, cancelled: false })

  const clearActivePolling = React.useCallback(() => {
    activePollRef.current.cancelled = true
    if (activePollRef.current.timerId) {
      clearTimeout(activePollRef.current.timerId)
      activePollRef.current.timerId = null
    }
  }, [])

  const fetchLogs = React.useCallback(
    async (linesCount: number) => {
      if (!service) return

      clearActivePolling()
      const pollHandle = { timerId: null as NodeJS.Timeout | null, cancelled: false }
      activePollRef.current = pollHandle

      setOutput(null)
      setError(null)
      setIsLoading(true)

      try {
        const postRes = await fetch("/api/ai-office/runtime/commands", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            serviceId: service.id,
            action: "logs",
            lines: linesCount,
          }),
        })

        if (!postRes.ok) {
          const errData = await postRes.json().catch(() => null)
          setError(errData?.error || labels.failed)
          setIsLoading(false)
          return
        }

        const postData = (await postRes.json()) as {
          ok: boolean
          data: { id: string }
        }
        const cmdId = postData.data.id

        const startTime = Date.now()
        const MAX_POLL_MS = 10_000
        const POLL_INTERVAL_MS = 500

        const pollStatus = async () => {
          if (pollHandle.cancelled) return

          if (Date.now() - startTime > MAX_POLL_MS) {
            setError(labels.timeout)
            setIsLoading(false)
            return
          }

          try {
            const getRes = await fetch(`/api/ai-office/runtime/commands/${cmdId}`)
            if (pollHandle.cancelled) return

            if (!getRes.ok) {
              const errData = await getRes.json().catch(() => null)
              setError(errData?.error || labels.failed)
              setIsLoading(false)
              return
            }

            const getData = (await getRes.json()) as {
              ok: boolean
              data: CommandView
            }
            const cmd = getData.data

            if (cmd.status === "succeeded") {
              setOutput(cmd.output ?? "")
              setIsLoading(false)
            } else if (cmd.status === "failed" || cmd.status === "expired") {
              setError(cmd.error || labels.failed)
              setIsLoading(false)
            } else {
              // Still queued or running
              pollHandle.timerId = setTimeout(pollStatus, POLL_INTERVAL_MS)
            }
          } catch {
            if (!pollHandle.cancelled) {
              setError(labels.failed)
              setIsLoading(false)
            }
          }
        }

        // Start initial poll after short delay
        pollHandle.timerId = setTimeout(pollStatus, POLL_INTERVAL_MS)
      } catch {
        if (!pollHandle.cancelled) {
          setError(labels.failed)
          setIsLoading(false)
        }
      }
    },
    [clearActivePolling, labels.failed, labels.timeout, service]
  )

  // Fetch when dialog opens with a valid service
  React.useEffect(() => {
    if (!open || !service) {
      clearActivePolling()
      return
    }

    let isSubscribed = true
    const timer = setTimeout(() => {
      if (isSubscribed) {
        fetchLogs(lines)
      }
    }, 0)

    return () => {
      isSubscribed = false
      clearTimeout(timer)
      clearActivePolling()
    }
  }, [clearActivePolling, fetchLogs, lines, open, service])

  // Cleanup on unmount
  React.useEffect(() => {
    return () => {
      clearActivePolling()
    }
  }, [clearActivePolling])

  const handleCopy = async () => {
    if (!output) return
    try {
      await navigator.clipboard.writeText(output)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore clipboard error
    }
  }

  const handleLinesChange = (newLines: number) => {
    setLines(newLines)
    if (open && service) {
      fetchLogs(newLines)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-4 sm:p-6">
        <DialogHeader className="gap-1 border-b border-border pb-3">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-bold text-foreground">
            <Terminal className="size-5 text-primary shrink-0" />
            <span>
              {labels.title}: {service?.id}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {service?.unit} ({service?.kind})
          </DialogDescription>
        </DialogHeader>

        {/* Controls row */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-1">
          <div className="flex items-center gap-2">
            <label
              htmlFor="log-lines-select"
              className="text-xs font-medium text-muted-foreground whitespace-nowrap"
            >
              {labels.lines}
            </label>
            <div className="relative inline-flex items-center">
              <select
                id="log-lines-select"
                value={lines}
                onChange={(e) => handleLinesChange(Number(e.target.value))}
                disabled={isLoading}
                className="appearance-none pr-10 pl-3 py-1.5 text-xs rounded-md border border-border bg-background text-foreground transition-colors hover:bg-muted/50 focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 cursor-pointer dark:[color-scheme:dark] [color-scheme:light]"
              >
                {LOG_LINE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchLogs(lines)}
              disabled={isLoading}
              className="text-xs gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span>{labels.refresh}</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleCopy}
              disabled={!output || isLoading}
              className="text-xs gap-1.5 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="size-3.5 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {labels.copied}
                  </span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5" />
                  <span>{labels.copy}</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Main Log Output Area */}
        <div className="flex-1 min-h-[240px] max-h-[60vh] relative rounded-lg border border-border bg-zinc-950 p-3 sm:p-4 overflow-hidden flex flex-col">
          {isLoading && !output && (
            <div className="flex flex-1 items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="size-4 animate-spin text-primary" />
              <span>{labels.loading}</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              <AlertCircle className="size-4 shrink-0 text-rose-400 mt-0.5" />
              <div className="flex-1 whitespace-pre-wrap">{error}</div>
            </div>
          )}

          {!isLoading && !error && output === "" && (
            <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
              {labels.empty}
            </div>
          )}

          {output !== null && output !== "" && (
            <pre className="flex-1 overflow-x-auto overflow-y-auto whitespace-pre font-mono text-xs text-zinc-200 leading-relaxed selection:bg-zinc-800">
              <code>{output}</code>
            </pre>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="cursor-pointer"
          >
            {labels.close}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
