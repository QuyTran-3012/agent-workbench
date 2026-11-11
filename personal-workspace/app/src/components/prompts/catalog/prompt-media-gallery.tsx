/* eslint-disable @next/next/no-img-element */
"use client"

import React, { useState } from "react"
import {
  AlertCircle,
  Clock,
  ExternalLink,
  Film,
  HardDrive,
  Hash,
  Image as ImageIcon,
  Maximize2,
  Play,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { StatusBadge } from "@/components/prompts/shared/prompt-badges"
import type { Locale } from "@/lib/i18n"
import type { PromptMediaDTO } from "@/modules/prompts/data/types"
import { PromptCopyButton } from "./prompt-copy-button"

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  let val = bytes
  let unitIndex = 0
  while (val >= 1024 && unitIndex < units.length - 1) {
    val /= 1024
    unitIndex++
  }
  return `${val.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`
}

export function PromptMediaGallery({
  media,
  locale,
  title = "Thư viện Media",
}: {
  media: PromptMediaDTO[]
  locale: Locale
  title?: string
}) {
  const [activeMediaModal, setActiveMediaModal] = useState<PromptMediaDTO | null>(null)
  const [activeVideoMap, setActiveVideoMap] = useState<Record<string, boolean>>({})

  const isVi = locale === "vi"

  if (!media || media.length === 0) {
    return (
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-primary" />
            <span>{title}</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center p-6 text-center text-muted-foreground border border-dashed rounded-lg bg-muted/20">
            <ImageIcon className="h-8 w-8 text-muted-foreground/40 mb-2" />
            <p className="text-sm font-medium">
              {isVi ? "Prompt này không có media đính kèm." : "No media attached to this prompt."}
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const handleStartVideo = (mediaId: string) => {
    setActiveVideoMap((prev) => ({ ...prev, [mediaId]: true }))
  }

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-primary" />
            <span>{title}</span>
            <span className="text-xs font-normal text-muted-foreground">
              ({media.length} {media.length === 1 ? "file" : "files"})
            </span>
          </CardTitle>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {media.map((item) => {
            const isVideo = item.role === "video" || item.mimeType?.startsWith("video/")
            const isReady = item.status === "ready"
            const mediaUrl =
              item.mediaUrl ??
              (item.assetId ? `/api/prompts/media/${item.assetId}` : null)
            const isVideoLoaded = Boolean(activeVideoMap[item.id])

            return (
              <div
                key={item.id}
                className="flex flex-col overflow-hidden rounded-lg border border-border/70 bg-card/60 shadow-xs group"
              >
                {/* Media Preview Box */}
                <div className="relative aspect-video w-full bg-muted/40 border-b flex items-center justify-center overflow-hidden">
                  {isReady && mediaUrl ? (
                    isVideo ? (
                      isVideoLoaded ? (
                        <video
                          src={mediaUrl}
                          controls
                          autoPlay
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-contain bg-black"
                        />
                      ) : (
                        <div className="relative h-full w-full flex items-center justify-center bg-black/80">
                          {item.cdnOriginalUrl ? (
                            <img
                              src={item.cdnOriginalUrl}
                              alt={item.mediaKey}
                              loading="lazy"
                              className="h-full w-full object-cover opacity-60"
                            />
                          ) : null}
                          <Button
                            type="button"
                            variant="default"
                            size="sm"
                            onClick={() => handleStartVideo(item.id)}
                            className="absolute rounded-full px-3 py-1.5 gap-1.5 shadow-md bg-primary/90 hover:bg-primary"
                          >
                            <Play className="h-4 w-4 fill-white" />
                            <span className="text-xs font-medium">
                              {isVi ? "Phát video" : "Play video"}
                            </span>
                          </Button>
                        </div>
                      )
                    ) : (
                      <div className="relative h-full w-full">
                        <img
                          src={mediaUrl}
                          alt={item.mediaKey}
                          loading="lazy"
                          className="h-full w-full object-contain cursor-pointer hover:scale-102 transition-transform duration-200"
                          onClick={() => setActiveMediaModal(item)}
                        />
                        <button
                          type="button"
                          onClick={() => setActiveMediaModal(item)}
                          className="absolute bottom-2 right-2 p-1.5 rounded-md bg-black/60 text-white hover:bg-black/80 transition-colors opacity-0 group-hover:opacity-100"
                          title={isVi ? "Xem kích thước gốc" : "View full size"}
                          aria-label={isVi ? "Xem kích thước gốc" : "View full size"}
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )
                  ) : (
                    /* Not ready or missing preview placeholder */
                    <div className="flex flex-col items-center justify-center gap-1.5 p-4 text-center text-muted-foreground">
                      {item.status === "missing" ? (
                        <AlertCircle className="h-6 w-6 text-amber-500" />
                      ) : item.status === "pending" || item.status === "downloading" ? (
                        <Clock className="h-6 w-6 text-blue-500 animate-pulse" />
                      ) : isVideo ? (
                        <Film className="h-6 w-6 text-muted-foreground/50" />
                      ) : (
                        <ImageIcon className="h-6 w-6 text-muted-foreground/50" />
                      )}
                      <span className="text-xs font-medium capitalize">
                        {item.status.replace(/_/g, " ")}
                      </span>
                    </div>
                  )}

                  {/* Role badge */}
                  <div className="absolute top-2 left-2 flex items-center gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/70 text-white backdrop-blur-xs">
                      {item.role}
                    </span>
                  </div>

                  {/* Status badge */}
                  <div className="absolute top-2 right-2">
                    <StatusBadge status={item.status} className="text-[10px] shadow-xs" />
                  </div>
                </div>

                {/* Media Details */}
                <div className="p-3 space-y-2 text-xs flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-muted-foreground font-mono text-[11px]">
                      <span className="truncate max-w-[180px]" title={item.mediaKey}>
                        {item.mediaKey}
                      </span>
                      {item.mimeType && <span>{item.mimeType}</span>}
                    </div>

                    <div className="flex items-center gap-1.5 text-muted-foreground text-[11px]">
                      <HardDrive className="h-3 w-3 shrink-0" />
                      <span>{formatBytes(item.byteSize)}</span>
                      {item.mappingConfidence && item.mappingConfidence !== "exact" && (
                        <span className="ml-auto text-[10px] text-amber-600 dark:text-amber-400 capitalize">
                          ({item.mappingConfidence})
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Sha256 Checksum */}
                  {item.assetId && (
                    <div className="pt-1.5 border-t border-border/50 flex items-center justify-between gap-1 text-[11px]">
                      <span className="flex items-center gap-1 text-muted-foreground font-mono truncate">
                        <Hash className="h-3 w-3 shrink-0" />
                        <span className="truncate max-w-[140px]" title={item.assetId}>
                          {item.assetId}
                        </span>
                      </span>
                      <PromptCopyButton
                        text={item.assetId}
                        label="Copy ID"
                        copiedLabel="Copied"
                        variant="ghost"
                        size="xs"
                        showLabel={false}
                        className="h-6 w-6 p-0"
                      />
                    </div>
                  )}

                  {/* Remote URL if available */}
                  {item.remoteUrl && (
                    <div className="pt-1 flex items-center justify-between text-[11px]">
                      <a
                        href={item.remoteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline truncate max-w-[200px]"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">URL nguồn</span>
                      </a>
                    </div>
                  )}

                  {item.errorMessage && (
                    <p className="text-[11px] text-destructive font-medium pt-1">
                      {item.errorMessage}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>

      {/* Lightbox Modal for Full Image View */}
      {activeMediaModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isVi ? "Xem ảnh lớn" : "Enlarged image view"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setActiveMediaModal(null)}
        >
          <div
            className="relative max-w-5xl max-h-[90vh] overflow-hidden rounded-lg bg-background p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-2 border-b">
              <span className="text-sm font-semibold truncate max-w-md">
                {activeMediaModal.mediaKey}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveMediaModal(null)}
                aria-label={isVi ? "Đóng" : "Close"}
                className="h-8 w-8 p-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex items-center justify-center p-4 max-h-[75vh] overflow-auto">
              <img
                src={
                  activeMediaModal.mediaUrl ??
                  (activeMediaModal.assetId
                    ? `/api/prompts/media/${activeMediaModal.assetId}`
                    : undefined)
                }
                alt={activeMediaModal.mediaKey}
                className="max-h-full max-w-full object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
