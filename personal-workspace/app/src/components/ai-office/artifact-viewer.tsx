"use client"

import * as React from "react"
import { FileText, Copy, Check, X, ShieldCheck } from "lucide-react"

export interface ArtifactViewerProps {
  artifact: {
    id?: string
    path: string
    type: string
    sha256: string
    content?: string
    sizeBytes?: number
  } | null
  onClose?: () => void
}

export function ArtifactViewer({ artifact, onClose }: ArtifactViewerProps) {
  const [copied, setCopied] = React.useState(false)

  if (!artifact) return null

  const handleCopy = () => {
    if (artifact.content) {
      navigator.clipboard.writeText(artifact.content)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const fileName = artifact.path.split(/[/\\]/).pop() || artifact.path
  const isDesign = [
    "ux-spec.md",
    "design-spec.md",
    "tokens.json",
    "design-tokens.json",
    "component-spec.md",
    "design-validation.md",
    "design-report.json",
  ].includes(fileName.toLowerCase())

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-md overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-neutral-500 shrink-0" />
          <span className="font-mono text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
            {fileName}
          </span>
          {isDesign && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300">
              Design
            </span>
          )}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="w-3 h-3" />
            {artifact.sha256.slice(0, 12)}…
          </span>
        </div>

        <div className="flex items-center gap-2">
          {artifact.content && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Đã chép" : "Sao chép"}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="p-4 max-h-[500px] overflow-y-auto font-mono text-xs text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap leading-relaxed bg-neutral-950/5 dark:bg-neutral-950/40">
        {artifact.content || "// Nội dung trống hoặc chưa tải được từ máy chủ"}
      </div>
    </div>
  )
}
