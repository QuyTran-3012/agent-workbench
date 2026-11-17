"use client"

import { useEffect, useRef, useState, useCallback } from "react"

export type RealtimeConnectionStatus =
  | "connecting"
  | "connected"
  | "disconnected"
  | "completed"
  | "error"

export type UsePipelineRealtimeOptions<T> = {
  endpoint: string | null
  initialData: T
  isTerminal?: (data: T) => boolean
  enabled?: boolean
  onUpdate?: (data: T) => void
  onComplete?: (data: T) => void
}

export function usePipelineRealtime<T>({
  endpoint,
  initialData,
  isTerminal,
  enabled = true,
  onUpdate,
  onComplete,
}: UsePipelineRealtimeOptions<T>) {
  const [data, setData] = useState<T>(initialData)
  const isTerminalRef = useRef(isTerminal)
  const onUpdateRef = useRef(onUpdate)
  const onCompleteRef = useRef(onComplete)
  const dataRef = useRef(data)

  useEffect(() => {
    isTerminalRef.current = isTerminal
    onUpdateRef.current = onUpdate
    onCompleteRef.current = onComplete
    dataRef.current = data
  })

  const [status, setStatus] = useState<RealtimeConnectionStatus>(() => {
    if (!enabled || !endpoint) return "disconnected"
    if (isTerminal?.(initialData)) return "completed"
    return "connecting"
  })
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const eventSourceRef = useRef<EventSource | null>(null)

  // Manual reconnect trigger
  const [connectKey, setConnectKey] = useState(0)
  const reconnect = useCallback(() => {
    setStatus("connecting")
    setErrorMessage(null)
    setConnectKey((k) => k + 1)
  }, [])

  // Sync state when batch is retried from terminal state
  const prevInitialDataRef = useRef(initialData)
  useEffect(() => {
    const prev = prevInitialDataRef.current
    prevInitialDataRef.current = initialData

    const wasTerminal = Boolean(
      isTerminal?.(prev) || isTerminal?.(dataRef.current)
    )
    const nowTerminal = Boolean(isTerminal?.(initialData))

    if (wasTerminal && !nowTerminal && prev !== initialData) {
      setData(initialData)
      setStatus("connecting")
      setErrorMessage(null)
      setConnectKey((k) => k + 1)
    }
  }, [initialData, isTerminal])

  // Reset state if base endpoint changes (e.g. switched to a different job)
  const prevEndpointRef = useRef(endpoint)
  useEffect(() => {
    const prevBase = prevEndpointRef.current?.split("?")[0]
    const currentBase = endpoint?.split("?")[0]
    prevEndpointRef.current = endpoint

    if (prevBase !== currentBase) {
      setData(initialData)
      setStatus(() => {
        if (!enabled || !endpoint) return "disconnected"
        if (isTerminal?.(initialData)) return "completed"
        return "connecting"
      })
      setErrorMessage(null)
    }
  }, [endpoint, enabled, initialData, isTerminal])

  useEffect(() => {
    if (!enabled || !endpoint) {
      return
    }

    // Only skip connection on initial mount (connectKey === 0) if data is already terminal and no reconnect was triggered
    if (connectKey === 0 && isTerminalRef.current?.(dataRef.current)) {
      return
    }

    const es = new EventSource(endpoint)
    eventSourceRef.current = es

    es.onopen = () => {
      setStatus("connected")
      setErrorMessage(null)
    }

    const handlePayload = (rawJson: string, isDone = false) => {
      try {
        const parsed = JSON.parse(rawJson) as T
        setData(parsed)
        setLastUpdated(new Date())
        onUpdateRef.current?.(parsed)

        if (isDone || isTerminalRef.current?.(parsed)) {
          setStatus("completed")
          onCompleteRef.current?.(parsed)
          es.close()
          if (eventSourceRef.current === es) {
            eventSourceRef.current = null
          }
        }
      } catch (err) {
        console.warn("[realtime-client] Failed to parse SSE event data", err)
      }
    }

    es.addEventListener("init", (event: MessageEvent) => {
      handlePayload(event.data, false)
    })

    es.addEventListener("update", (event: MessageEvent) => {
      handlePayload(event.data, false)
    })

    es.addEventListener("complete", (event: MessageEvent) => {
      handlePayload(event.data, true)
    })

    es.addEventListener("error", (event: MessageEvent) => {
      if (es.readyState === EventSource.CLOSED) {
        setStatus("disconnected")
      } else {
        setStatus("connecting") // Auto-reconnecting
      }
      if (event.data) {
        try {
          const errObj = JSON.parse(event.data)
          setErrorMessage(errObj.message || "Connection error")
          setStatus("error")
        } catch {
          // ignore
        }
      }
    })

    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) {
        setStatus("disconnected")
      } else {
        // EventSource is attempting reconnection automatically
        setStatus("connecting")
      }
    }

    // Tab visibility handling: when user returns to the tab, check status
    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        if (!eventSourceRef.current && !isTerminalRef.current?.(dataRef.current)) {
          reconnect()
        }
      }
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange)
    }

    return () => {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange)
      }
      es.close()
      if (eventSourceRef.current === es) {
        eventSourceRef.current = null
      }
    }
  }, [endpoint, enabled, connectKey, reconnect])

  const effectiveStatus: RealtimeConnectionStatus =
    !enabled || !endpoint ? "disconnected" : status

  return {
    data,
    status: effectiveStatus,
    lastUpdated,
    errorMessage,
    reconnect,
  }
}
