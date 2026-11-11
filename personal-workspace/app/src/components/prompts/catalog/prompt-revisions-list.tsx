"use client"

import React, { useState } from "react"
import { ChevronDown, ChevronUp, Clock, GitCommit, Hash, History } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { PromptRevisionDTO } from "@/modules/prompts/data/types"
import { formatPromptDateTime } from "@/components/prompts/shared/format-date"
import { PromptCopyButton } from "./prompt-copy-button"

export function PromptRevisionsList({
  revisions,
  currentVersion,
  locale,
  title = "Lịch sử phiên bản",
}: {
  revisions: PromptRevisionDTO[]
  currentVersion: number
  locale: Locale
  title?: string
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const isVi = locale === "vi"

  if (!revisions || revisions.length === 0) {
    return null
  }

  // Sort descending by version or scrapedAt
  const sorted = [...revisions].sort((a, b) => b.version - a.version)

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id))
  }

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <span>{title}</span>
            <span className="text-xs font-normal text-muted-foreground">
              ({revisions.length} {revisions.length === 1 ? "phiên bản" : "phiên bản"})
            </span>
          </CardTitle>
        </div>
      </CardHeader>

      <CardContent>
        <div className="space-y-3">
          {sorted.map((rev) => {
            const isCurrent = rev.version === currentVersion
            const isExpanded = expandedId === rev.id
            const scrapedDate = rev.scrapedAt
              ? formatPromptDateTime(rev.scrapedAt, isVi)
              : null

            return (
              <div
                key={rev.id}
                className={cn(
                  "rounded-lg border transition-colors overflow-hidden",
                  isCurrent ? "border-primary/50 bg-primary/5" : "border-border bg-card"
                )}
              >
                {/* Revision Header */}
                <div
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-3 gap-2 cursor-pointer hover:bg-muted/40"
                  onClick={() => toggleExpand(rev.id)}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full",
                        isCurrent
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-secondary-foreground"
                      )}
                    >
                      <GitCommit className="h-3 w-3" />
                      v{rev.version}
                    </span>

                    {isCurrent && (
                      <span className="text-[11px] font-semibold text-primary uppercase tracking-wide">
                        {isVi ? "Hiện tại" : "Current"}
                      </span>
                    )}

                    {scrapedDate && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        <span>{scrapedDate}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Hash */}
                    <div
                      className="flex items-center gap-1 text-xs font-mono text-muted-foreground bg-muted/60 px-2 py-0.5 rounded"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Hash className="h-3 w-3" />
                      <span className="truncate max-w-[100px] sm:max-w-[140px]" title={rev.contentHash}>
                        {rev.contentHash}
                      </span>
                      <PromptCopyButton
                        text={rev.contentHash}
                        label="Copy Hash"
                        copiedLabel="Copied"
                        variant="ghost"
                        size="xs"
                        showLabel={false}
                        className="h-5 w-5 p-0"
                      />
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      aria-label={isVi ? "Mở rộng chi tiết phiên bản" : "Toggle revision details"}
                      aria-expanded={isExpanded}
                      className="h-7 w-7 p-0"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>

                {/* Collapsible Content */}
                {isExpanded && (
                  <div className="p-3 pt-0 border-t mt-2 space-y-2 bg-muted/10">
                    <div className="flex items-center justify-between pt-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        {isVi ? "Nội dung phiên bản này:" : "Prompt text for this version:"}
                      </span>
                      <PromptCopyButton
                        text={rev.promptText}
                        label={isVi ? "Sao chép" : "Copy"}
                        copiedLabel={isVi ? "Đã sao chép!" : "Copied!"}
                        variant="outline"
                        size="xs"
                      />
                    </div>

                    <pre className="p-3 rounded-md bg-muted/50 font-mono text-xs text-foreground whitespace-pre-wrap break-words leading-relaxed max-h-[300px] overflow-auto select-text">
                      {rev.promptText}
                    </pre>

                    {rev.description && (
                      <div className="text-xs text-muted-foreground italic pt-1">
                        {rev.description}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
