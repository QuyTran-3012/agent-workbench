"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { buildSrcdoc } from "./build-srcdoc"

export type CodeRunStatus = "idle" | "running" | "done" | "timeout" | "error"

export interface ConsoleLine {
  seq: number
  line: string
  level: "log" | "info" | "warn" | "error" | "debug"
  ms: number
  phase: "sync" | "async"
}

export interface UseCodeRunReturn {
  status: CodeRunStatus
  lines: ConsoleLine[]
  errorMessage?: string
  run: (code: string) => void
  stop: () => void
  reset: () => void
}

const HARD_TIMEOUT_MS = 3000
const QUIET_PERIOD_MS = 1500
const MAX_LINES = 500
const MAX_CHARS_PER_LINE = 2000

export function useCodeRun(): UseCodeRunReturn {
  const [status, setStatus] = useState<CodeRunStatus>("idle")
  const [lines, setLines] = useState<ConsoleLine[]>([])
  const [errorMessage, setErrorMessage] = useState<string | undefined>()

  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const hardTimerRef = useRef<NodeJS.Timeout | null>(null)
  const quietTimerRef = useRef<NodeJS.Timeout | null>(null)
  const runIdRef = useRef<string | null>(null)
  const linesRef = useRef<ConsoleLine[]>([])

  const removeIframe = useCallback(() => {
    if (iframeRef.current) {
      try {
        if (iframeRef.current.parentNode) {
          iframeRef.current.parentNode.removeChild(iframeRef.current)
        }
      } catch {
        // ignore removal error
      }
      iframeRef.current = null
    }
  }, [])

  const clearTimers = useCallback(() => {
    if (hardTimerRef.current) {
      clearTimeout(hardTimerRef.current)
      hardTimerRef.current = null
    }
    if (quietTimerRef.current) {
      clearTimeout(quietTimerRef.current)
      quietTimerRef.current = null
    }
  }, [])

  const stop = useCallback(() => {
    clearTimers()
    removeIframe()
    runIdRef.current = null
    setStatus((prev) => (prev === "running" ? "done" : prev))
  }, [clearTimers, removeIframe])

  const reset = useCallback(() => {
    clearTimers()
    removeIframe()
    runIdRef.current = null
    setLines([])
    linesRef.current = []
    setErrorMessage(undefined)
    setStatus("idle")
  }, [clearTimers, removeIframe])

  const scheduleQuietTimer = useCallback(() => {
    if (quietTimerRef.current) {
      clearTimeout(quietTimerRef.current)
    }
    quietTimerRef.current = setTimeout(() => {
      clearTimers()
      removeIframe()
      runIdRef.current = null
      setStatus("done")
    }, QUIET_PERIOD_MS)
  }, [clearTimers, removeIframe])

  const run = useCallback(
    (code: string) => {
      // Clean up previous run
      clearTimers()
      removeIframe()

      const runId = `run-${Math.random().toString(36).slice(2, 9)}-${Date.now()}`
      runIdRef.current = runId
      linesRef.current = []
      setLines([])
      setErrorMessage(undefined)
      setStatus("running")

      // Create strictly sandboxed iframe: NO allow-same-origin, NO allow-modals/forms/popups
      const iframe = document.createElement("iframe")
      iframe.setAttribute("sandbox", "allow-scripts")
      iframe.style.display = "none"
      iframe.setAttribute("aria-hidden", "true")
      iframe.srcdoc = buildSrcdoc(code, runId)
      iframeRef.current = iframe
      document.body.appendChild(iframe)

      // Hard timeout 3000 ms -> remove iframe, status "timeout"
      hardTimerRef.current = setTimeout(() => {
        clearTimers()
        removeIframe()
        runIdRef.current = null
        setStatus("timeout")
      }, HARD_TIMEOUT_MS)
    },
    [clearTimers, removeIframe]
  )

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const iframe = iframeRef.current
      if (!iframe || event.source !== iframe.contentWindow) {
        return
      }

      const data = event.data
      if (
        !data ||
        typeof data !== "object" ||
        data.source !== "es-runner" ||
        data.runId !== runIdRef.current
      ) {
        return
      }

      if (data.type === "line") {
        if (linesRef.current.length >= MAX_LINES) {
          return
        }

        const rawLine = typeof data.line === "string" ? data.line : String(data.line ?? "")
        const truncatedLine =
          rawLine.length > MAX_CHARS_PER_LINE ? rawLine.slice(0, MAX_CHARS_PER_LINE) : rawLine

        const validLevels = ["log", "info", "warn", "error", "debug"] as const
        const level = validLevels.includes(data.level) ? data.level : "log"

        const newLine: ConsoleLine = {
          seq: typeof data.seq === "number" ? data.seq : linesRef.current.length + 1,
          line: truncatedLine,
          level,
          ms: typeof data.ms === "number" ? data.ms : 0,
          phase: data.phase === "async" ? "async" : "sync",
        }

        linesRef.current = [...linesRef.current, newLine]
        setLines([...linesRef.current])
        scheduleQuietTimer()
      } else if (data.type === "sync-done") {
        scheduleQuietTimer()
      } else if (data.type === "error") {
        const err = typeof data.error === "string" ? data.error : "Runtime error"
        setErrorMessage(err)
        clearTimers()
        removeIframe()
        runIdRef.current = null
        setStatus("error")
      } else if (data.type === "done") {
        clearTimers()
        removeIframe()
        runIdRef.current = null
        setStatus("done")
      }
    }

    window.addEventListener("message", handleMessage)
    return () => {
      window.removeEventListener("message", handleMessage)
      clearTimers()
      removeIframe()
    }
  }, [clearTimers, removeIframe, scheduleQuietTimer])

  return {
    status,
    lines,
    errorMessage,
    run,
    stop,
    reset,
  }
}
