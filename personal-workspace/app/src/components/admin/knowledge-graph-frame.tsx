"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { useTheme } from "next-themes"

import {
  DEFAULT_KNOWLEDGE_GRAPH_VIEW,
  type KnowledgeGraphViewId,
} from "@/lib/knowledge-graph-views"
import { cn } from "@/lib/utils"

export interface KnowledgeGraphFrameProps {
  view?: KnowledgeGraphViewId
  title: string
  className?: string
  fallbackUnavailable?: React.ReactNode
}

const emptySubscribe = () => () => {}

function useMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )
}

export function KnowledgeGraphFrame({
  view = DEFAULT_KNOWLEDGE_GRAPH_VIEW,
  title,
  className,
  fallbackUnavailable,
}: KnowledgeGraphFrameProps) {
  const { theme, resolvedTheme } = useTheme()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const mounted = useMounted()
  const [loadStatus, setLoadStatus] = useState<
    "loading" | "ok" | "missing" | "error"
  >("loading")

  // System, light, or dark based on next-themes preference
  const activeTheme =
    theme === "system" ? "system" : (resolvedTheme ?? theme ?? "light")

  // Retain the theme from initial client render so the iframe doesn't navigate/reload when toggling
  const [initialTheme] = useState(activeTheme)

  // Verify availability via HEAD request so 404 responses are caught
  // (Standard iframes fire onLoad even on HTTP 404, which must not be treated as success)
  useEffect(() => {
    let cancelled = false

    fetch(`/api/admin/knowledge-graph?view=${encodeURIComponent(view)}`, {
      method: "HEAD",
    })
      .then((res) => {
        if (cancelled) return
        if (res.status === 404) {
          setLoadStatus("missing")
        } else if (!res.ok) {
          setLoadStatus("error")
        } else {
          setLoadStatus("ok")
        }
      })
      .catch(() => {
        if (!cancelled) setLoadStatus("error")
      })

    return () => {
      cancelled = true
    }
  }, [view])

  // Sync theme changes to iframe via postMessage without reloading iframe
  useEffect(() => {
    if (!mounted || loadStatus !== "ok") return
    const iframeWindow = iframeRef.current?.contentWindow
    if (!iframeWindow) return

    iframeWindow.postMessage(
      {
        type: "THEME_CHANGE",
        theme: activeTheme,
      },
      "*"
    )
  }, [activeTheme, mounted, loadStatus])

  const handleLoad = () => {
    const iframeWindow = iframeRef.current?.contentWindow
    if (!iframeWindow) return

    iframeWindow.postMessage(
      {
        type: "THEME_CHANGE",
        theme: activeTheme,
      },
      "*"
    )
  }

  if (loadStatus === "missing" && fallbackUnavailable) {
    return <>{fallbackUnavailable}</>
  }

  if (!mounted || loadStatus === "loading") {
    return (
      <div
        className={cn(
          "h-[calc(100svh-14rem)] min-h-[22rem] sm:min-h-[28rem] md:min-h-[32rem] w-full rounded-xl border border-border bg-card animate-pulse",
          className
        )}
      />
    )
  }

  if (loadStatus === "error") {
    return (
      <div
        className={cn(
          "flex h-[calc(100svh-14rem)] min-h-[22rem] sm:min-h-[28rem] md:min-h-[32rem] w-full flex-col items-center justify-center rounded-xl border border-destructive/30 bg-card p-6 text-center",
          className
        )}
      >
        <p className="text-sm font-medium text-destructive">
          Không thể tải sơ đồ. Vui lòng thử lại sau.
        </p>
      </div>
    )
  }

  const src = `/api/admin/knowledge-graph?view=${encodeURIComponent(view)}&theme=${encodeURIComponent(initialTheme)}`

  return (
    <iframe
      ref={iframeRef}
      src={src}
      title={title}
      sandbox="allow-scripts allow-downloads"
      referrerPolicy="no-referrer"
      onLoad={handleLoad}
      className={cn(
        "h-[calc(100svh-14rem)] min-h-[22rem] sm:min-h-[28rem] md:min-h-[32rem] w-full rounded-xl border border-border bg-card",
        className
      )}
    />
  )
}
