"use client"

import { BookOpen, Box, Captions, Check, Newspaper, Sparkles, type LucideIcon } from "lucide-react"

import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { PIPELINES, type PipelineId } from "@/modules/studio/pipelines"

export interface PipelinePickerProps {
  locale?: Locale
  value?: string
  onChange?: (pipelineId: PipelineId) => void
  disabled?: boolean
}

type PipelineInfo = {
  title: { vi: string; en: string }
  description: { vi: string; en: string }
  icon: LucideIcon
}

const PIPELINE_INFO: Record<PipelineId, PipelineInfo> = {
  ai_muse: {
    title: { vi: "AI Muse Video", en: "AI Muse Video" },
    description: {
      vi: "Quy trình AI viết kịch bản, lời thoại từng giây và dựng video bằng Remotion.",
      en: "Automated AI script writing, second-accurate dialogue and Remotion rendering.",
    },
    icon: Sparkles,
  },
  philosophy: {
    title: { vi: "Video triết lý", en: "Philosophy video" },
    description: {
      vi: "AI viết lời kể ngắn kèm trích dẫn, đọc giọng và dựng video dọc 9:16.",
      en: "AI writes a short narration with quotes, voices it and renders a 9:16 video.",
    },
    icon: BookOpen,
  },
  vietsub: {
    title: { vi: "Auto Vietsub", en: "Auto Vietsub" },
    description: {
      vi: "Tự động phiên âm giọng nói, dịch và chèn phụ đề vào video.",
      en: "Automated transcription, translation, and subtitle overlay.",
    },
    icon: Captions,
  },
  news: {
    title: { vi: "AI Bản Tin", en: "AI News Anchor" },
    description: {
      vi: "Tạo video tin tức tự động với phát thanh viên AI ảo.",
      en: "Automated news bulletin videos with AI virtual anchor.",
    },
    icon: Newspaper,
  },
  blender: {
    title: { vi: "Blender 3D", en: "Blender 3D" },
    description: {
      vi: "Dựng hình chuyển động và diễn hoạt 3D kết hợp Blender.",
      en: "3D animation rendering with Blender integration.",
    },
    icon: Box,
  },
}

export function PipelinePicker({
  locale = "vi",
  value = "ai_muse",
  onChange,
  disabled = false,
}: PipelinePickerProps) {
  const comingSoonLabel = locale === "vi" ? "Sắp có" : "Coming soon"

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-5">
      {PIPELINES.map((pipeline) => {
        const info = PIPELINE_INFO[pipeline.id]
        const Icon = info.icon
        const isSelected = value === pipeline.id
        const isInteractive = pipeline.enabled && !disabled

        return (
          <button
            key={pipeline.id}
            type="button"
            disabled={!isInteractive}
            onClick={() => {
              if (isInteractive && onChange) {
                onChange(pipeline.id)
              }
            }}
            aria-pressed={pipeline.enabled ? isSelected : undefined}
            className={cn(
              "relative flex flex-col items-start rounded-lg border p-3 sm:p-4 text-left transition-all",
              pipeline.enabled
                ? isSelected
                  ? "border-primary bg-primary/5 ring-1 ring-primary shadow-sm"
                  : "border-border bg-card hover:border-foreground/30 hover:shadow-sm"
                : "cursor-not-allowed border-dashed border-border bg-muted/30 opacity-60",
              disabled && "pointer-events-none opacity-50"
            )}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <div
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-md border",
                  pipeline.enabled
                    ? isSelected
                      ? "border-primary/30 bg-primary/10 text-primary"
                      : "border-border bg-muted text-foreground"
                    : "border-border/50 bg-muted/50 text-muted-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
              </div>

              {!pipeline.enabled && (
                <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-muted-foreground bg-muted">
                  {comingSoonLabel}
                </span>
              )}

              {pipeline.enabled && isSelected && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="h-3 w-3" />
                </span>
              )}
            </div>

            <div className="mt-2.5 sm:mt-3 flex flex-col gap-1">
              <span className="text-xs sm:text-sm font-semibold tracking-tight text-foreground">
                {info.title[locale]}
              </span>
              <p className="text-[11px] sm:text-xs text-muted-foreground line-clamp-2 sm:line-clamp-3">
                {info.description[locale]}
              </p>
            </div>
          </button>
        )
      })}
    </div>
  )
}
