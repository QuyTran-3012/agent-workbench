"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { useTheme } from "next-themes"

import { cn } from "@/lib/utils"

interface KnowledgeGraphFrameProps {
  title: string
  className?: string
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
  title,
  className,
}: KnowledgeGraphFrameProps) {
  const { theme, resolvedTheme } = useTheme()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const mounted = useMounted()

  // System, light, or dark based on next-themes preference
  const activeTheme =
    theme === "system" ? "system" : (resolvedTheme ?? theme ?? "light")

  // Retain the theme from initial client render so the iframe doesn't navigate/reload when toggling
  const [initialTheme] = useState(activeTheme)

  // Sync theme changes to iframe via postMessage
  useEffect(() => {
    if (!mounted) return
    const iframeWindow = iframeRef.current?.contentWindow
    if (!iframeWindow) return

    iframeWindow.postMessage(
      {
        type: "THEME_CHANGE",
        theme: activeTheme,
      },
      "*"
    )
  }, [activeTheme, mounted])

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

  if (!mounted) {
    return (
      <div
        className={cn(
          "h-[calc(100svh-13rem)] min-h-[30rem] w-full rounded-xl border bg-card animate-pulse",
          className
        )}
      />
    )
  }

  return (
    <iframe
      ref={iframeRef}
      src={`/api/admin/knowledge-graph?theme=${encodeURIComponent(initialTheme)}`}
      title={title}
      sandbox="allow-scripts allow-downloads"
      referrerPolicy="no-referrer"
      onLoad={handleLoad}
      className={cn(
        "h-[calc(100svh-13rem)] min-h-[30rem] w-full rounded-xl border bg-card",
        className
      )}
    />
  )
}
