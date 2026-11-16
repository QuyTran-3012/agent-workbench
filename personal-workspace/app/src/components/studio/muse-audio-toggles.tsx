"use client"

import { useState, useTransition } from "react"
import { VolumeX, Subtitles, Mic } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { setMuseAudioOptions } from "@/modules/studio/muse/audio-options-actions"

interface MuseAudioTogglesProps {
  videoId: string
  noVoice: boolean
  subtitles: boolean
  voiceMerge: boolean
  disabled?: boolean
  locale: Locale
}

export function MuseAudioToggles({
  videoId,
  noVoice: initialNoVoice,
  subtitles: initialSubtitles,
  voiceMerge: initialVoiceMerge,
  disabled = false,
  locale,
}: MuseAudioTogglesProps) {
  const isVi = locale === "vi"

  const [noVoice, setNoVoice] = useState(initialNoVoice)
  const [subtitles, setSubtitles] = useState(initialSubtitles)
  const [voiceMerge, setVoiceMerge] = useState(initialVoiceMerge)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const isDisabled = disabled || isPending
  const isVoiceMergeDisabled = isDisabled || !noVoice

  const handleNoVoiceChange = (checked: boolean) => {
    setError(null)
    setNoVoice(checked)
    if (!checked) {
      setVoiceMerge(false)
    }
    startTransition(async () => {
      const res = await setMuseAudioOptions(videoId, { noVoice: checked })
      if (!res.ok) {
        setNoVoice(initialNoVoice)
        setVoiceMerge(initialVoiceMerge)
        setError(res.code)
      } else {
        setNoVoice(res.data.noVoice)
        setVoiceMerge(res.data.voiceMerge)
      }
    })
  }

  const handleSubtitlesChange = (checked: boolean) => {
    setError(null)
    setSubtitles(checked)
    startTransition(async () => {
      const res = await setMuseAudioOptions(videoId, { subtitles: checked })
      if (!res.ok) {
        setSubtitles(initialSubtitles)
        setError(res.code)
      } else {
        setSubtitles(res.data.subtitles)
      }
    })
  }

  const handleVoiceMergeChange = (checked: boolean) => {
    setError(null)
    setVoiceMerge(checked)
    startTransition(async () => {
      const res = await setMuseAudioOptions(videoId, { voiceMerge: checked })
      if (!res.ok) {
        setVoiceMerge(initialVoiceMerge)
        setError(res.code)
      } else {
        setVoiceMerge(res.data.voiceMerge)
      }
    })
  }

  return (
    <section className="rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-xs space-y-3.5">
      <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {isVi ? "Tùy chọn âm thanh & phụ đề" : "Audio & Subtitle Options"}
        </h3>
        {isPending && (
          <span className="text-[11px] text-muted-foreground animate-pulse">
            {isVi ? "Đang lưu..." : "Saving..."}
          </span>
        )}
      </div>

      {error && (
        <p className="text-xs text-destructive">
          {error === "VOICE_MERGE_NEEDS_NO_VOICE"
            ? isVi
              ? "Ghép giọng CIT yêu cầu bật tùy chọn Không tiếng nói."
              : "CIT voice merge requires No voice to be enabled."
            : error === "BUSY"
              ? isVi
                ? "Video đang xử lý hoặc render, không thể đổi tùy chọn."
                : "Video is busy processing or rendering."
              : isVi
                ? "Có lỗi xảy ra khi lưu tùy chọn."
                : "Failed to update audio options."}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Switch 1: No Voice */}
        <div className="space-y-1.5 rounded-lg border border-border/50 bg-muted/20 p-3">
          <div className="flex items-center justify-between gap-2">
            <Label
              htmlFor={`toggle-no-voice-${videoId}`}
              className={cn(
                "flex items-center gap-1.5 font-medium cursor-pointer text-xs sm:text-sm",
                isDisabled && "cursor-not-allowed opacity-60"
              )}
            >
              <VolumeX className="size-4 shrink-0 text-primary" />
              <span>{isVi ? "Không tiếng nói" : "No voice"}</span>
            </Label>
            <Switch
              id={`toggle-no-voice-${videoId}`}
              checked={noVoice}
              onCheckedChange={handleNoVoiceChange}
              disabled={isDisabled}
            />
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {isVi
              ? "Thay đổi tùy chọn này sẽ đánh dấu các clip hiện có là cũ và cần gửi lại Muse."
              : "Changing this option marks existing clips outdated and they must be sent to Muse again."}
          </p>
        </div>

        {/* Switch 2: Subtitles */}
        <div className="space-y-1.5 rounded-lg border border-border/50 bg-muted/20 p-3">
          <div className="flex items-center justify-between gap-2">
            <Label
              htmlFor={`toggle-subtitles-${videoId}`}
              className={cn(
                "flex items-center gap-1.5 font-medium cursor-pointer text-xs sm:text-sm",
                isDisabled && "cursor-not-allowed opacity-60"
              )}
            >
              <Subtitles className="size-4 shrink-0 text-primary" />
              <span>{isVi ? "Phụ đề" : "Subtitles"}</span>
            </Label>
            <Switch
              id={`toggle-subtitles-${videoId}`}
              checked={subtitles}
              onCheckedChange={handleSubtitlesChange}
              disabled={isDisabled}
            />
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {isVi
              ? "Hiển thị phụ đề trên video qua bản dựng Remotion."
              : "Render caption subtitles in video via Remotion."}
          </p>
        </div>

        {/* Switch 3: CIT Voice Merge */}
        <div
          className={cn(
            "space-y-1.5 rounded-lg border border-border/50 bg-muted/20 p-3 transition-opacity",
            !noVoice && "opacity-60"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <Label
              htmlFor={`toggle-voice-merge-${videoId}`}
              className={cn(
                "flex items-center gap-1.5 font-medium cursor-pointer text-xs sm:text-sm",
                isVoiceMergeDisabled && "cursor-not-allowed opacity-60"
              )}
            >
              <Mic className="size-4 shrink-0 text-primary" />
              <span>{isVi ? "Ghép giọng CIT" : "CIT voice merge"}</span>
            </Label>
            <Switch
              id={`toggle-voice-merge-${videoId}`}
              checked={voiceMerge}
              onCheckedChange={handleVoiceMergeChange}
              disabled={isVoiceMergeDisabled}
            />
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {!noVoice
              ? isVi
                ? "Yêu cầu bật tùy chọn Không tiếng nói."
                : "Requires No voice to be enabled."
              : isVi
                ? "Ghép giọng đọc lồng tiếng qua dịch vụ CIT."
                : "Merge spoken voice over ambient clips using CIT."}
          </p>
        </div>
      </div>
    </section>
  )
}
