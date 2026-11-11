/* eslint-disable @next/next/no-img-element */
"use client"

import React, { useState } from "react"
import Link from "next/link"
import {
  Calendar,
  Cpu,
  FileCode,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Play,
  Star,
  StickyNote,
} from "lucide-react"

import { Card } from "@/components/ui/card"
import { buttonVariants } from "@/components/ui/button"
import { SourceBadge, TypeBadge } from "@/components/prompts/shared/prompt-badges"
import { formatPromptDate } from "@/components/prompts/shared/format-date"
import { cn } from "@/lib/utils"
import type { Locale } from "@/lib/i18n"
import type { PromptSummaryDTO } from "@/modules/prompts/data/types"
import { PromptCopyButton } from "./prompt-copy-button"

function FallbackMediaIcon({ type }: { type: string }) {
  switch (type) {
    case "video":
      return <Film className="h-8 w-8 text-muted-foreground/50" />
    case "image":
      return <ImageIcon className="h-8 w-8 text-muted-foreground/50" />
    case "skill":
    case "website":
    case "structured":
      return <FileCode className="h-8 w-8 text-muted-foreground/50" />
    case "audio":
      return <Music className="h-8 w-8 text-muted-foreground/50" />
    default:
      return <FileText className="h-8 w-8 text-muted-foreground/50" />
  }
}

export function PromptCard({
  item,
  locale,
  copyLabel = "Sao chép",
  copiedLabel = "Đã sao chép",
  viewDetailLabel = "Chi tiết",
  detectedAtLabel = "Phát hiện lúc",
}: {
  item: PromptSummaryDTO
  locale: Locale
  copyLabel?: string
  copiedLabel?: string
  viewDetailLabel?: string
  detectedAtLabel?: string
}) {
  const [imageError, setImageError] = useState(false)

  const mediaUrl =
    item.thumbnail?.mediaUrl ??
    (item.thumbnail?.assetId
      ? `/api/prompts/media/${item.thumbnail.assetId}`
      : null)

  const hasMedia = Boolean(mediaUrl && !imageError)
  const isVideo = item.normalizedType === "video"
  const modelName = item.normalizedModel || item.sourceModel

  const formattedDate = item.firstSeenAt
    ? formatPromptDate(item.firstSeenAt, locale === "vi")
    : null

  return (
    <Card className="flex flex-col h-full overflow-hidden border border-border/70 hover:border-primary/50 transition-all duration-200 shadow-xs hover:shadow-md group bg-card">
      {/* Media Poster / Thumbnail header */}
      <div className="relative aspect-video w-full overflow-hidden bg-muted/40 border-b flex items-center justify-center">
        {hasMedia ? (
          <>
            {/* Lazy loaded thumbnail image */}
            <img
              src={mediaUrl!}
              alt={item.displayTitle}
              loading="lazy"
              onError={() => setImageError(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            {isVideo && (
              <div className="absolute inset-0 bg-black/25 flex items-center justify-center pointer-events-none group-hover:bg-black/35 transition-colors">
                <div className="rounded-full bg-black/60 p-2 text-white shadow-sm backdrop-blur-xs">
                  <Play className="h-4 w-4 fill-white translate-x-0.5" />
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center gap-1.5 p-4 text-muted-foreground">
            <FallbackMediaIcon type={item.normalizedType} />
            <span className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground/70">
              {item.normalizedType}
            </span>
          </div>
        )}

        {/* Top Badges Overlay */}
        <div className="absolute top-2 left-2 flex flex-wrap gap-1 max-w-[85%]">
          <SourceBadge source={item.sourceKey} className="shadow-xs backdrop-blur-xs bg-background/90" />
          <TypeBadge type={item.normalizedType} className="shadow-xs backdrop-blur-xs bg-background/90" />
        </div>

        {/* Quality or Archive warning chip */}
        <div className="absolute top-2 right-2 flex items-center gap-1">
          {item.archivedAt && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-muted/90 text-muted-foreground border">
              Archived
            </span>
          )}
          {item.contentStatus !== "valid" && (
            <span
              className={cn(
                "text-[10px] font-semibold px-1.5 py-0.5 rounded border backdrop-blur-xs",
                item.contentStatus === "incomplete"
                  ? "bg-amber-500/80 text-white border-amber-600"
                  : "bg-blue-500/80 text-white border-blue-600"
              )}
            >
              {item.contentStatus === "incomplete" ? "Incomplete" : "Review"}
            </span>
          )}
          {item.userState?.isFavorite && (
            <span
              className="p-1 rounded-full bg-amber-500 text-white shadow-xs"
              title="Favorited"
            >
              <Star className="h-3 w-3 fill-white" />
            </span>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-col flex-1 p-3.5 space-y-2.5">
        {/* Title */}
        <div className="flex items-start justify-between gap-1.5">
          <Link
            href={`/resources/prompts/${item.id}`}
            className="font-semibold text-sm leading-snug line-clamp-2 text-foreground hover:text-primary transition-colors flex-1"
            title={item.displayTitle}
          >
            {item.displayTitle}
          </Link>
          {item.userState?.note && (
            <span title="Has personal note" className="text-muted-foreground shrink-0 mt-0.5">
              <StickyNote className="h-3.5 w-3.5" />
            </span>
          )}
        </div>

        {/* Prompt Text Excerpt */}
        <p className="text-xs text-muted-foreground line-clamp-3 font-mono bg-muted/30 p-2 rounded-md border border-border/40 select-text leading-relaxed">
          {item.promptExcerpt}
        </p>

        {/* Metadata info: Model & Detected date */}
        <div className="flex flex-wrap items-center justify-between text-[11px] text-muted-foreground/90 gap-y-1 pt-1 mt-auto">
          {modelName ? (
            <span
              className="inline-flex items-center gap-1 truncate max-w-[150px] font-medium"
              title={`Model: ${modelName}`}
            >
              <Cpu className="h-3 w-3 shrink-0 text-muted-foreground/70" />
              <span className="truncate">{modelName}</span>
            </span>
          ) : (
            <span />
          )}

          {formattedDate && (
            <span
              className="inline-flex items-center gap-1 text-muted-foreground/80 shrink-0"
              title={`${detectedAtLabel}: ${formattedDate}`}
            >
              <Calendar className="h-3 w-3 shrink-0" />
              <span>{formattedDate}</span>
            </span>
          )}
        </div>
      </div>

      {/* Card Footer Actions */}
      <div className="px-3.5 py-2.5 border-t bg-muted/20 flex items-center justify-between gap-2">
        <PromptCopyButton
          text={item.promptExcerpt}
          label={copyLabel}
          copiedLabel={copiedLabel}
          variant="ghost"
          size="xs"
          showLabel={false}
          className="h-7 w-7 p-0"
        />

        <Link
          href={`/resources/prompts/${item.id}`}
          className={cn(
            buttonVariants({ variant: "outline", size: "xs" }),
            "h-7 text-xs font-medium px-2.5 ml-auto hover:bg-primary hover:text-primary-foreground transition-colors"
          )}
        >
          {viewDetailLabel}
        </Link>
      </div>
    </Card>
  )
}
