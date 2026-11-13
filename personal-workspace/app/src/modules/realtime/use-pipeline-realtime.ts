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
  const [status, setStatus] = useState<RealtimeConnectionStatus>(() => {
    if (!enabled || !endpoint) return "disconnected"
    if (isTerminal?.(initialData)) return "completed"
    return "connecting"
  })
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const eventSourceRef = useRef<EventSource | null>(null)
  const isTerminalRef = useRef(isTerminal)
  isTerminalRef.current = isTerminal
  const onUpdateRef = useRef(onUpdate)
  onUpdateRef.current = onUpdate
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete

  // Manual reconnect trigger
  const [connectKey, setConnectKey] = useState(0)
  const reconnect = useCallback(() => {
    setConnectKey((k) => k + 1)
  }, [])

  useEffect(() => {
    if (!enabled || !endpoint) {
      setStatus("disconnected")
      return
    }

    if (isTerminalRef.current?.(data)) {
      setStatus("completed")
      return
    }

    setStatus("connecting")
    setErrorMessage(null)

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
          eventSourceRef.current = null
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
      if (document.visibilityState === "visible") {
        if (eventSourceRef.current && eventSourceRef.current.readyState === EventSource.CLOSED) {
          reconnect()
        }
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      es.close()
      if (eventSourceRef.current === es) {
        eventSourceRef.current = null
      }
    }
  }, [endpoint, enabled, connectKey])

  return {
    data,
    status,
    lastUpdated,
    errorMessage,
    reconnect,
  }
}
