"use client"

import React, { useState } from "react"
import { Check, Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function PromptCopyButton({
  text,
  label = "Sao chép prompt",
  copiedLabel = "Đã sao chép!",
  className,
  variant = "outline",
  size = "sm",
  showLabel = true,
}: {
  text: string
  label?: string
  copiedLabel?: string
  className?: string
  variant?: "default" | "outline" | "secondary" | "ghost"
  size?: "default" | "sm" | "xs" | "icon" | "icon-sm"
  showLabel?: boolean
}) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        const textArea = document.createElement("textarea")
        textArea.value = text
        textArea.style.position = "fixed"
        textArea.style.left = "-999999px"
        document.body.appendChild(textArea)
        textArea.focus()
        textArea.select()
        document.execCommand("copy")
        textArea.remove()
      }
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error("Failed to copy:", err)
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleCopy}
      className={cn("transition-all duration-200 gap-1.5", className)}
      aria-label={copied ? copiedLabel : label}
      title={copied ? copiedLabel : label}
    >
      {copied ? (
        <>
          <Check className="h-4 w-4 text-green-600 dark:text-green-400" />
          {showLabel && (
            <span className="text-green-600 dark:text-green-400 font-medium">
              {copiedLabel}
            </span>
          )}
        </>
      ) : (
        <>
          <Copy className="h-4 w-4" />
          {showLabel && <span>{label}</span>}
        </>
      )}
    </Button>
  )
}
