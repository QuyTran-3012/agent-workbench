"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { VolumeX, Subtitles, Mic, LoaderCircle } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { setMuseAudioOptions } from "@/modules/studio/muse/audio-options-actions"
import { museVoiceText } from "@/modules/studio/muse/voice-text"
import { isSceneAudioFresh } from "@/modules/studio/philosophy/audio-hash"
import { setPhiloVoiceAction } from "@/modules/studio/philosophy/media-actions"
import { requestTtsAction } from "@/modules/studio/philosophy/tts-actions"
import { speedRange, VoicePicker } from "@/components/studio/voice-picker"
import type { VoiceView } from "@/modules/studio/philosophy/voices"

interface MuseAudioTogglesProps {
  videoId: string
  noVoice: boolean
  subtitles: boolean
  voiceMerge: boolean
  disabled?: boolean
  locale: Locale
  voiceId?: string | null
  voiceSpeed?: number | null
  voices?: VoiceView[]
  scenes?: Array<{
    id: string
    dialogue: unknown
    audioAssetId: string | null
    audioTextHash: string | null
  }>
}

export function MuseAudioToggles({
  videoId,
  noVoice: initialNoVoice,
  subtitles: initialSubtitles,
  voiceMerge: initialVoiceMerge,
  disabled = false,
  locale,
  voiceId = null,
  voiceSpeed = 1,
  voices = [],
  scenes = [],
}: MuseAudioTogglesProps) {
  const router = useRouter()
  const isVi = locale === "vi"

  const [noVoice, setNoVoice] = useState(initialNoVoice)
  const [subtitles, setSubtitles] = useState(initialSubtitles)
  const [voiceMerge, setVoiceMerge] = useState(initialVoiceMerge)
  const [currentVoiceId, setCurrentVoiceId] = useState<string | null>(voiceId)
  const [currentSpeed, setCurrentSpeed] = useState<number>(voiceSpeed ?? 1)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [isTtsPending, startTtsTransition] = useTransition()

  const isDisabled = disabled || isPending || isTtsPending
  const speedLimits = speedRange(voices.find((v) => v.id === currentVoiceId)?.engine)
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

  // Thống kê cảnh có lời thoại và cảnh đã có audio tươi mới khớp hash
  const dialogueScenes = scenes.filter((s) => museVoiceText(s.dialogue).length > 0)
  const totalAudioScenes = dialogueScenes.length
  const freshAudioScenes = dialogueScenes.filter((s) => {
    const text = museVoiceText(s.dialogue)
    return isSceneAudioFresh(
      { narration: text, audioAssetId: s.audioAssetId, audioTextHash: s.audioTextHash },
      { voiceId: currentVoiceId, voiceSpeed: currentSpeed }
    )
  }).length
  const needAudioCount = totalAudioScenes - freshAudioScenes
  const voiceReady = Boolean(currentVoiceId)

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
              : error === "ELEVEN_NO_KEY"
                ? isVi
                  ? "Chưa đặt ELEVENLABS_API_KEY trong .env."
                  : "ELEVENLABS_API_KEY is not set in .env."
              : error === "CIT_UNAVAILABLE"
                ? isVi
                  ? "Không kết nối được dịch vụ CIT. Hãy bật CIT rồi bấm Đọc giọng lại."
                  : "CIT service unavailable. Please check CIT service."
                : isVi
                  ? `Có lỗi xảy ra: ${error}`
                  : `Error: ${error}`}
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

      {/* Voice selection & TTS generation UI when voice merge is on */}
      {voiceMerge && (
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-border/60 text-xs text-muted-foreground">
          <label htmlFor={`muse-voice-${videoId}`} className="font-medium text-foreground">
            {isVi ? "Giọng đọc:" : "Voice:"}
          </label>
          <VoicePicker
            id={`muse-voice-${videoId}`}
            voices={voices}
            value={currentVoiceId}
            disabled={isDisabled}
            placeholder={`-- ${isVi ? "Chưa chọn giọng" : "Select voice"} --`}
            className="h-8 appearance-none rounded-md border border-input bg-background px-2.5 py-1 pr-8 text-xs text-foreground dark:[color-scheme:dark] [color-scheme:light]"
            onChange={(val) => {
              setCurrentVoiceId(val)
              startTransition(async () => {
                const res = await setPhiloVoiceAction(videoId, val, currentSpeed)
                if (!res.ok) {
                  setError(res.code)
                } else {
                  router.refresh()
                }
              })
            }}
          />

          {voices.length === 0 && (
            <span className="text-destructive">
              {isVi
                ? "Chưa có giọng cho ngôn ngữ video. Vào Cài đặt, tab Giọng, để đồng bộ."
                : "No voice for this video's language. Sync voices in Settings, Voice tabs."}
            </span>
          )}

          <label htmlFor={`muse-voice-speed-${videoId}`} className="font-medium text-foreground">
            {isVi ? "Tốc độ" : "Speed"}
            {speedLimits.max < 2 ? ` (${speedLimits.min}–${speedLimits.max})` : ""}:
          </label>
          <input
            id={`muse-voice-speed-${videoId}`}
            key={currentSpeed}
            type="number"
            min={speedLimits.min}
            max={speedLimits.max}
            step={0.05}
            defaultValue={currentSpeed}
            disabled={isDisabled || !voiceReady}
            onBlur={(e) => {
              const n = Number(e.target.value)
              if (n !== currentSpeed && currentVoiceId) {
                setCurrentSpeed(n)
                startTransition(async () => {
                  const res = await setPhiloVoiceAction(videoId, currentVoiceId, n)
                  if (!res.ok) {
                    setError(res.code)
                  } else {
                    router.refresh()
                  }
                })
              }
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="h-8 w-16 rounded-md border border-input bg-background px-2 text-xs text-foreground"
          />

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isDisabled || !voiceReady || needAudioCount === 0}
            onClick={() => {
              setError(null)
              startTtsTransition(async () => {
                const res = await requestTtsAction(videoId)
                if (!res.ok) {
                  setError(res.code)
                } else {
                  router.refresh()
                }
              })
            }}
            className="h-8 text-xs font-medium"
          >
            {isTtsPending ? (
              <LoaderCircle className="mr-1.5 size-3.5 animate-spin" />
            ) : (
              <Mic className="mr-1.5 size-3.5 text-primary" />
            )}
            {isVi ? "Đọc giọng" : "Generate voice"}
            {needAudioCount > 0 ? ` (${needAudioCount})` : ""}
          </Button>

          <span className="text-xs font-medium text-muted-foreground sm:ml-auto">
            {isVi
              ? `${freshAudioScenes}/${totalAudioScenes} cảnh có giọng đọc hiện tại`
              : `${freshAudioScenes}/${totalAudioScenes} scenes have current audio`}
          </span>
        </div>
      )}
    </section>
  )
}
