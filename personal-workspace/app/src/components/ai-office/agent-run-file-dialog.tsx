"use client"

import * as React from "react"
import { Loader2 } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { AgentRunAttempt } from "@/modules/ai-office/agent-run-files"
import type { StageAttemptsLabels } from "./stage-attempts"

export type AgentRunDialogKind = "input" | "output" | "log"

export interface AgentRunFileDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  attempt: AgentRunAttempt | null
  initialKind: AgentRunDialogKind
  labels: StageAttemptsLabels
}

const defaultTypeLabels: Record<string, string> = {
  "run.started": "Bắt đầu chạy",
  "run.completed": "Chạy thành công",
  "run.failed": "Chạy thất bại",
  "task.blocked": "Task bị chặn",
  "agent.progress": "Tiến độ",
}

function formatEventTime(isoString: string): string {
  try {
    const d = new Date(isoString)
    if (isNaN(d.getTime())) return isoString
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  } catch {
    return isoString
  }
}

interface DialogContentInnerProps {
  attempt: AgentRunAttempt
  initialKind: AgentRunDialogKind
  labels: StageAttemptsLabels
}

function DialogContentInner({
  attempt,
  initialKind,
  labels,
}: DialogContentInnerProps) {
  const [selectedOutput, setSelectedOutput] = React.useState<string>(
    attempt.files.outputs[0] ?? ""
  )
  const [selectedLogTab, setSelectedLogTab] = React.useState<
    "timeline" | "stdout" | "stderr"
  >("timeline")
  const [fileCache, setFileCache] = React.useState<
    Record<string, { content: string; truncated: boolean } | null>
  >({})
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const activeFileName = React.useMemo(() => {
    if (initialKind === "input") return "prompt.md"
    if (initialKind === "output") return selectedOutput ? `out/${selectedOutput}` : null
    if (initialKind === "log") {
      if (selectedLogTab === "stdout") return "out/stdout.log"
      if (selectedLogTab === "stderr") return "out/stderr.log"
      return null
    }
    return null
  }, [initialKind, selectedOutput, selectedLogTab])

  React.useEffect(() => {
    if (!activeFileName || fileCache[activeFileName] !== undefined) return

    let cancelled = false
    const timer = setTimeout(() => {
      if (cancelled) return
      setIsLoading(true)
      setError(null)

      fetch(
        `/api/ai-office/agent-runs/${encodeURIComponent(attempt.id)}/file?name=${encodeURIComponent(activeFileName)}`
      )
        .then(async (res) => {
          if (!res.ok) {
            const body = await res.json().catch(() => ({}))
            throw new Error(body.error || "Failed to load file")
          }
          return res.json()
        })
        .then((json) => {
          if (!cancelled) {
            setFileCache((prev) => ({
              ...prev,
              [activeFileName]: json.data,
            }))
            setIsLoading(false)
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err.message || "Failed to load file")
            setIsLoading(false)
          }
        })
    }, 0)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [activeFileName, attempt.id, fileCache])

  const attemptTitle = `#${attempt.attempt ?? 1}`
  let title = `${labels.dialogInputTitle ?? "Input"} — ${attemptTitle}`
  if (initialKind === "output") {
    title = `${labels.dialogOutputTitle ?? "Output"} — ${attemptTitle}`
  } else if (initialKind === "log") {
    title = `${labels.dialogLogTitle ?? "Log"} — ${attemptTitle}`
  }

  const currentFileData = activeFileName ? fileCache[activeFileName] : null

  return (
    <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col gap-3 p-5">
      <DialogHeader className="gap-1">
        <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
        <DialogDescription className="text-xs text-muted-foreground">
          {attempt.cli} · {attempt.role} · {attempt.status}
        </DialogDescription>
      </DialogHeader>

      {/* Output Tabs */}
      {initialKind === "output" && attempt.files.outputs.length > 0 && (
        <div className="flex flex-wrap gap-1 border-b pb-2">
          {attempt.files.outputs.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setSelectedOutput(name)}
              className={`px-2.5 py-1 text-xs font-mono rounded transition-colors ${
                selectedOutput === name
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {/* Log Tabs */}
      {initialKind === "log" && (
        <div className="flex items-center gap-1 border-b pb-2">
          <button
            type="button"
            onClick={() => setSelectedLogTab("timeline")}
            className={`px-2.5 py-1 text-xs rounded transition-colors ${
              selectedLogTab === "timeline"
                ? "bg-primary text-primary-foreground font-semibold"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {labels.timelineTab ?? "Diễn biến"}
          </button>
          {attempt.files.stdout && (
            <button
              type="button"
              onClick={() => setSelectedLogTab("stdout")}
              className={`px-2.5 py-1 text-xs font-mono rounded transition-colors ${
                selectedLogTab === "stdout"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              stdout
            </button>
          )}
          {attempt.files.stderr && (
            <button
              type="button"
              onClick={() => setSelectedLogTab("stderr")}
              className={`px-2.5 py-1 text-xs font-mono rounded transition-colors ${
                selectedLogTab === "stderr"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              stderr
            </button>
          )}
          {!attempt.files.stdout && !attempt.files.stderr && (
            <span className="text-xs text-muted-foreground px-2 py-1">
              {labels.noLogs ?? "Chưa có log"}
            </span>
          )}
        </div>
      )}

      {/* Truncated notice banner */}
      {currentFileData?.truncated && (
        <div className="text-xs text-amber-600 dark:text-amber-400 font-medium">
          {labels.truncatedNotice ?? "(đã cắt, chỉ hiện phần cuối)"}
        </div>
      )}

      {/* Content area */}
      <div className="flex-1 overflow-hidden flex flex-col min-h-0">
        {initialKind === "log" && selectedLogTab === "timeline" ? (
          <pre
            data-testid="agent-run-timeline"
            className="font-mono text-xs whitespace-pre-wrap break-words max-h-[70vh] overflow-y-auto p-3.5 rounded-md bg-muted/50 border leading-relaxed flex-1 select-text"
          >
            {attempt.events.length === 0 ? (
              <span className="text-muted-foreground">
                {labels.empty ?? "Chưa có sự kiện nào"}
              </span>
            ) : (
              attempt.events.map((ev, i) => {
                const time = formatEventTime(ev.createdAt)
                const typeLabel =
                  labels.events?.[ev.type] ?? defaultTypeLabels[ev.type] ?? ev.type
                return (
                  <div key={i} className="py-0.5">
                    {time} — {typeLabel}
                    {ev.message ? ` — ${ev.message}` : ""}
                  </div>
                )
              })
            )}
          </pre>
        ) : isLoading ? (
          <div className="flex items-center justify-center p-12 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin mr-2" />
            {labels.loading ?? "Đang tải..."}
          </div>
        ) : error ? (
          <div className="p-4 text-xs text-destructive">{error}</div>
        ) : currentFileData ? (
          <pre
            data-testid="agent-run-file-content"
            className="font-mono text-xs whitespace-pre-wrap break-words max-h-[70vh] overflow-y-auto p-3.5 rounded-md bg-muted/50 border leading-relaxed flex-1 select-text"
          >
            {currentFileData.content}
          </pre>
        ) : (
          <div className="text-xs text-muted-foreground p-4">
            {labels.empty ?? "Không có nội dung"}
          </div>
        )}
      </div>
    </DialogContent>
  )
}

export function AgentRunFileDialog({
  open,
  onOpenChange,
  attempt,
  initialKind,
  labels,
}: AgentRunFileDialogProps) {
  if (!attempt) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContentInner
          key={`${attempt.id}-${initialKind}`}
          attempt={attempt}
          initialKind={initialKind}
          labels={labels}
        />
      )}
    </Dialog>
  )
}
