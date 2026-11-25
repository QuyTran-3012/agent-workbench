"use client"

import React, { useMemo, useState } from "react"
import {
  AlertCircle,
  Check,
  Clock,
  ListOrdered,
  Loader2,
  Play,
  RotateCcw,
  Square,
  Terminal,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { RunnableExample } from "@/modules/engineering-studio/examples/schema"
import { compareOutput } from "./compare-output"
import { useCodeRun } from "./use-code-run"

export interface RunnableExampleProps {
  example: RunnableExample
  locale?: Locale
}

export function RunnableExampleCard({
  example,
  locale = "vi",
}: RunnableExampleProps) {
  const t = dictionaries[locale].engineeringStudio
  const [code, setCode] = useState(example.code)
  const [selectedStepIndex, setSelectedStepIndex] = useState<number | null>(null)

  const { status, lines, errorMessage, run, stop, reset } = useCodeRun()

  // Find the step in flow whose output equals the latest matched console line
  const activeStepIndex = useMemo(() => {
    if (lines.length === 0) return null
    for (let i = lines.length - 1; i >= 0; i--) {
      const lineText = lines[i].line.trim()
      // find from end of flow
      for (let s = example.flow.length - 1; s >= 0; s--) {
        if (example.flow[s].output !== undefined && example.flow[s].output!.trim() === lineText) {
          return s
        }
      }
    }
    return null
  }, [lines, example.flow])

  // Current highlighted step (manual click takes precedence, otherwise latest matched)
  const currentStepIndex = selectedStepIndex !== null ? selectedStepIndex : activeStepIndex
  const currentStep = currentStepIndex !== null ? example.flow[currentStepIndex] : null
  const highlightedLine = currentStep?.line ?? null

  // Line comparison actual vs expected
  const actualLines = useMemo(() => lines.map((l) => l.line), [lines])
  const compareResult = useMemo(
    () => compareOutput(actualLines, example.expectedOutput),
    [actualLines, example.expectedOutput]
  )

  const codeLines = useMemo(() => code.split("\n"), [code])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault()
      const textarea = e.currentTarget
      const start = textarea.selectionStart
      const end = textarea.selectionEnd
      const val = textarea.value
      const updated = val.substring(0, start) + "  " + val.substring(end)
      setCode(updated)
      requestAnimationFrame(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 2
      })
    }
  }

  const handleRun = () => {
    setSelectedStepIndex(null)
    run(code)
  }

  const handleReset = () => {
    setCode(example.code)
    setSelectedStepIndex(null)
    reset()
  }

  const isResetDisabled =
    code === example.code && lines.length === 0 && status === "idle"

  return (
    <div className="rounded-xl border border-border bg-card p-4 md:p-6 shadow-sm space-y-4">
      {/* Header: Title, Description, Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-foreground tracking-tight">
              {example.title}
            </h3>
            {/* Status Chip */}
            {status === "idle" && (
              <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium bg-muted text-muted-foreground border border-border">
                {t.runner.statusIdle}
              </span>
            )}
            {status === "running" && (
              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                <Loader2 className="h-3 w-3 animate-spin" />
                {t.runner.statusRunning}
              </span>
            )}
            {status === "done" && (
              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <Check className="h-3 w-3" />
                {t.runner.statusDone}
              </span>
            )}
            {status === "timeout" && (
              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <Clock className="h-3 w-3" />
                {t.runner.statusTimeout}
              </span>
            )}
            {status === "error" && (
              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium bg-destructive/10 text-destructive border border-destructive/20">
                <AlertCircle className="h-3 w-3" />
                {t.runner.statusError}
              </span>
            )}
          </div>
          {example.description && (
            <p className="text-xs text-muted-foreground leading-relaxed">
              {example.description}
            </p>
          )}
        </div>

        {/* Buttons: Khôi phục / Chạy / Dừng */}
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReset}
            disabled={isResetDisabled}
            className="h-8 gap-1.5 px-2.5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.runner.reset}</span>
          </Button>

          {status === "running" ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={stop}
              className="h-8 gap-1.5 px-3 text-xs"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>{t.runner.stop}</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleRun}
              className="h-8 gap-1.5 px-3 text-xs"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{t.runner.run}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Code Editor Container */}
      <div className="relative flex rounded-lg border border-border bg-muted/20 overflow-hidden font-mono text-xs leading-5">
        {/* Line Numbers Gutter */}
        <div className="select-none py-2 px-2 text-right text-muted-foreground/50 bg-muted/30 border-r border-border shrink-0 min-w-[2.5rem]">
          {codeLines.map((_, i) => {
            const lineNum = i + 1
            const isHighlight = lineNum === highlightedLine
            return (
              <div
                key={lineNum}
                className={cn(
                  "h-5 px-1 rounded transition-colors",
                  isHighlight && "bg-primary/20 text-primary font-bold"
                )}
              >
                {lineNum}
              </div>
            )
          })}
        </div>

        {/* Textarea + Line Highlight Overlay */}
        <div className="relative flex-1 overflow-x-auto">
          {/* Background Highlight Strip */}
          <div className="absolute inset-0 pointer-events-none py-2 select-none">
            {codeLines.map((_, i) => {
              const lineNum = i + 1
              const isHighlight = lineNum === highlightedLine
              return (
                <div
                  key={lineNum}
                  className={cn(
                    "h-5 w-full transition-colors",
                    isHighlight && "bg-primary/10 border-l-2 border-primary"
                  )}
                />
              )
            })}
          </div>

          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={handleKeyDown}
            className="w-full h-full resize-y font-mono text-xs leading-5 py-2 px-3 bg-transparent text-foreground whitespace-pre overflow-x-auto focus:outline-none min-h-[140px]"
            rows={Math.max(codeLines.length, 5)}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            aria-label={example.title}
          />
        </div>
      </div>

      {/* Two Panes: Console and Expected Output */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Console Pane */}
        <div className="rounded-lg border border-border bg-card p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-foreground">
            <div className="flex items-center gap-1.5">
              <Terminal className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{t.runner.consoleTitle}</span>
            </div>
            {lines.length > 0 && (
              <span className="text-[11px] font-mono text-muted-foreground">
                {lines.length} {lines.length === 1 ? "line" : "lines"}
              </span>
            )}
          </div>

          <div
            className="rounded-md border border-border/80 bg-muted/30 p-2.5 font-mono text-xs max-h-56 overflow-y-auto space-y-1"
            tabIndex={0}
            role="region"
            aria-label={t.runner.consoleTitle}
          >
            {lines.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                {t.runner.emptyConsole}
              </div>
            ) : (
              lines.map((l) => (
                <div
                  key={l.seq}
                  className="flex items-start gap-1.5 py-0.5 border-b border-border/30 last:border-b-0"
                >
                  <span className="text-muted-foreground/60 select-none w-5 text-right shrink-0">
                    #{l.seq}
                  </span>
                  <span
                    className={cn(
                      "text-[9px] px-1 py-0.2 rounded font-medium uppercase shrink-0 select-none",
                      l.phase === "sync"
                        ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                        : "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20"
                    )}
                  >
                    {l.phase === "sync" ? t.runner.syncPhase : t.runner.asyncPhase}
                  </span>
                  <span className="text-muted-foreground/60 shrink-0 select-none text-[10px]">
                    +{l.ms}ms
                  </span>
                  <span
                    className={cn(
                      "flex-1 break-all whitespace-pre-wrap",
                      l.level === "error" && "text-destructive font-medium",
                      l.level === "warn" && "text-amber-600 dark:text-amber-400",
                      l.level === "info" && "text-blue-600 dark:text-blue-400",
                      l.level === "debug" && "text-muted-foreground",
                      l.level === "log" && "text-foreground"
                    )}
                  >
                    {l.line}
                  </span>
                </div>
              ))
            )}
          </div>

          {errorMessage && status === "error" && (
            <div className="rounded-md border border-destructive/20 bg-destructive/10 p-2 text-xs text-destructive">
              {errorMessage}
            </div>
          )}
        </div>

        {/* Expected Output Pane */}
        <div className="rounded-lg border border-border bg-card p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-foreground">
            <div className="flex items-center gap-1.5">
              <span>{t.runner.expectedOutputTitle}</span>
            </div>
            {/* Match summary badge */}
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-medium border",
                compareResult.isAllMatched
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : lines.length > 0
                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                    : "bg-muted text-muted-foreground border-border"
              )}
            >
              {t.runner.matchSummary
                .replace("{matched}", String(compareResult.matchedCount))
                .replace("{total}", String(compareResult.totalExpected))}
            </span>
          </div>

          <div
            className="rounded-md border border-border/80 bg-muted/30 p-2.5 font-mono text-xs max-h-56 overflow-y-auto space-y-1"
            tabIndex={0}
            role="region"
            aria-label={t.runner.expectedOutputTitle}
          >
            {compareResult.lines.map((item, idx) => (
              <div
                key={idx}
                className="flex items-start gap-1.5 py-0.5 border-b border-border/30 last:border-b-0"
              >
                <span className="shrink-0 w-4 pt-0.5 flex justify-center">
                  {item.status === "match" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : item.status === "mismatch" ? (
                    <X className="h-3.5 w-3.5 text-destructive" />
                  ) : item.status === "extra" ? (
                    <span className="text-[10px] text-amber-500 font-bold">+</span>
                  ) : (
                    <span className="text-muted-foreground/40 text-[10px]">○</span>
                  )}
                </span>
                <span
                  className={cn(
                    "flex-1 break-all whitespace-pre-wrap",
                    item.status === "match" && "text-foreground",
                    item.status === "mismatch" && "text-destructive line-through opacity-80",
                    item.status === "missing" && "text-muted-foreground/60",
                    item.status === "extra" && "text-amber-600 dark:text-amber-400 italic"
                  )}
                >
                  {item.expected ?? item.actual}
                </span>
                {item.status === "mismatch" && item.actual && (
                  <span className="text-[10px] text-destructive shrink-0 font-sans">
                    ({item.actual})
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Run Flow (Luồng chạy) */}
      {example.flow.length > 0 && (
        <div className="space-y-2 pt-1">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <ListOrdered className="h-3.5 w-3.5" />
            <span>{t.runner.runFlowTitle}</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {example.flow.map((step, idx) => {
              const isCurrent = currentStepIndex === idx
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setSelectedStepIndex(selectedStepIndex === idx ? null : idx)
                  }}
                  className={cn(
                    "text-left rounded-lg p-2.5 text-xs transition-all border flex items-start gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary",
                    isCurrent
                      ? "bg-primary/10 border-primary/50 shadow-sm"
                      : "bg-card hover:bg-muted/30 border-border/70"
                  )}
                  aria-pressed={isCurrent}
                >
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold mt-0.5",
                      isCurrent
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {idx + 1}
                  </span>
                  <div className="flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {step.line && (
                        <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium bg-muted text-foreground/80 border border-border/80">
                          {t.runner.lineLabel.replace("{line}", String(step.line))}
                        </span>
                      )}
                      {step.output && (
                        <span className="inline-flex items-center font-mono rounded px-1.5 py-0.5 text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          &rarr; {step.output}
                        </span>
                      )}
                    </div>
                    <p
                      className={cn(
                        "text-xs leading-relaxed",
                        isCurrent
                          ? "text-foreground font-medium"
                          : "text-muted-foreground"
                      )}
                    >
                      {step.note}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
