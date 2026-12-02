"use client"

import { useRef, useState, useTransition } from "react"
import { AlertTriangle, FileText, History, ChevronDown, GripVertical, ImageUp, Mic, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react"

import { PromptRecord } from "../prompt-record"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { buildImagePrompt, frameRatio } from "@/modules/studio/philosophy/image-prompt"
import { cn } from "@/lib/utils"
import {
  deletePhiloSceneAction,
  restoreSceneImageAction,
  updatePhiloSceneAction,
  uploadSceneImageAction,
} from "@/modules/studio/philosophy/media-actions"
import type { PhiloSceneView } from "@/modules/studio/philosophy/player-data"
import { PAN_VALUES, missingQuotes, type StoredQuote } from "@/modules/studio/philosophy/script-schema"
import { requestImagesAction } from "@/modules/studio/philosophy/image-actions"
import { requestTtsAction } from "@/modules/studio/philosophy/tts-actions"
import { setSceneStyleAction, setSceneTransitionAction, setSceneVisualDirectionAction } from "@/modules/studio/philosophy/media-actions"
import type { CombinationPresetView, MoodView, StyleView } from "@/modules/studio/philosophy/styles"
import { DEFAULT_TRANSITION, parseTransition, TRANSITIONS, type TransitionId } from "@/modules/studio/remotion/transitions"
import { SceneAudioPlayer } from "./scene-audio-player"
import { StylePicker } from "./style-picker"
import { TransitionPicker } from "./transition-picker"

export const actionErrorText = (code: string): string =>
  ({
    FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
    NOT_FOUND: "Không tìm thấy dữ liệu.",
    BUSY: "Video đang có tác vụ chạy, vui lòng chờ xong rồi thử lại.",
    INVALID: "Dữ liệu không hợp lệ.",
    INVALID_IMAGE: "Chọn một file ảnh hợp lệ.",
    INVALID_AUDIO: "Chọn một file nhạc hợp lệ.",
    FILE_TOO_LARGE: "File quá lớn (ảnh tối đa 5 MB, nhạc tối đa 20 MB).",
    NO_VOICE: "Chưa chọn giọng đọc cho video này.",
    VOICE_LANGUAGE_MISMATCH: "Giọng đọc không cùng ngôn ngữ với video.",
    NOTHING_TO_DO: "Không còn cảnh nào cần đọc lại.",
    NO_VISUAL: "Cảnh chưa có mô tả hình ảnh để tạo ảnh.",
    NO_IMAGE_MODEL: "Chưa chọn model ảnh trong Cài đặt Studio (hoặc provider thiếu API key).",
    IMAGE_NETWORK_ERROR: "Không gọi được dịch vụ tạo ảnh.",
    IMAGE_EMPTY_RESPONSE: "Dịch vụ tạo ảnh không trả về ảnh.",
    NO_AI_KEY: "Chưa cấu hình API key cho AI viết kịch bản.",
    WRONG_PIPELINE: "Video này không thuộc pipeline triết lý.",
  })[code] ?? (code.startsWith("IMAGE_HTTP_") ? `Dịch vụ tạo ảnh báo lỗi (${code.slice(11)}).` : `Không thực hiện được (${code}).`)

const selectClass =
  "h-9 w-full appearance-none rounded-lg border border-input bg-background pl-2.5 pr-10 text-sm dark:[color-scheme:dark] [color-scheme:light]"
const inputClass = "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"

const PAN_LABEL: Record<string, string> = {
  left: "Sang trái",
  right: "Sang phải",
  up: "Lên",
  down: "Xuống",
  none: "Đứng yên",
}
const QUOTE_STATUS: Record<StoredQuote["status"], string> = {
  composed: "Sáng tác",
  attributed_unverified: "Gán tên, chưa kiểm",
  verified: "Đã kiểm nguồn",
}

export function PhiloSceneCard(props: {
  videoId: string
  locale?: "vi" | "en"
  scene: PhiloSceneView
  locked: boolean
  voiceReady: boolean
  styles?: StyleView[]
  moods?: MoodView[]
  presets?: CombinationPresetView[]
  aspect?: "16:9" | "9:16"
  layout?: string
  videoStyleId?: string | null
  videoTransition?: TransitionId
  /** Kéo thả: đưa cảnh ở vị trí `from` tới vị trí `to`. */
  onReorder?: (from: number, to: number) => void
  onDone: (error?: string) => void
}) {
  const { locale = "vi", videoId, scene, locked, voiceReady, styles = [], moods = [], presets = [], aspect = "9:16", layout = "fullbleed", videoStyleId = null, videoTransition = DEFAULT_TRANSITION, onReorder, onDone } = props
  const resolvedStyle = styles.find((s) => s.id === (scene.styleId ?? videoStyleId)) ?? null
  const resolvedVideoTransition = parseTransition(videoTransition)
  const videoTransitionName = TRANSITIONS.find((t) => t.id === resolvedVideoTransition)?.name ?? TRANSITIONS[0].name
  const [name, setName] = useState(scene.name)
  const [narration, setNarration] = useState(scene.narration)
  const [viewOpen, setViewOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [compareId, setCompareId] = useState<string | null>(null)
  const compare = scene.imageHistory.find((h) => h.id === compareId) ?? null
  const [visual, setVisual] = useState(scene.visual)
  const [quotes, setQuotes] = useState<StoredQuote[]>(scene.quotes)
  const [motion, setMotion] = useState(scene.motion)
  const [tail, setTail] = useState(scene.tailFrames ?? 15)
  const [pending, start] = useTransition()
  const fileRef = useRef<HTMLInputElement>(null)

  const missing = missingQuotes(narration, quotes)
  const dirty =
    name !== scene.name ||
    narration !== scene.narration ||
    visual !== scene.visual ||
    JSON.stringify(quotes) !== JSON.stringify(scene.quotes) ||
    JSON.stringify(motion) !== JSON.stringify(scene.motion) ||
    tail !== (scene.tailFrames ?? 15)
  const disabled = locked || pending

  const run = (fn: () => Promise<{ ok: boolean; code?: string }>) =>
    start(async () => {
      const res = await fn()
      onDone(res.ok ? undefined : actionErrorText(res.code ?? "UNKNOWN"))
    })

  const setQuote = (i: number, patch: Partial<StoredQuote>) =>
    setQuotes((qs) => qs.map((q, k) => (k === i ? { ...q, ...patch } : q)))

  const resetEdits = () => {
    setName(scene.name)
    setNarration(scene.narration)
    setVisual(scene.visual)
    setQuotes(scene.quotes)
    setMotion(scene.motion)
    setTail(scene.tailFrames ?? 15)
  }

  const audioLabel = !scene.hasAudio ? "Chưa đọc giọng" : scene.audioFresh ? "Đã đọc giọng" : "Cần đọc lại"

  return (
    <li
      className="space-y-3 rounded-xl border border-border bg-card p-3"
      data-scene-id={scene.id}
      onDragOver={onReorder && !disabled ? (e) => e.preventDefault() : undefined}
      onDrop={
        onReorder && !disabled
          ? (e) => {
              const from = Number(e.dataTransfer.getData("text/plain"))
              if (Number.isInteger(from) && from !== scene.position) onReorder(from, scene.position)
            }
          : undefined
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {onReorder && (
          <span
            draggable={!disabled}
            onDragStart={(e) => e.dataTransfer.setData("text/plain", String(scene.position))}
            title="Kéo để đổi vị trí cảnh"
            aria-hidden
            className={cn("cursor-grab text-muted-foreground", disabled && "cursor-not-allowed opacity-40")}
          >
            <GripVertical className="size-4" />
          </span>
        )}
        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">#{scene.position + 1}</span>
        <input
          aria-label="Tên cảnh"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={disabled}
          className={cn(inputClass, "min-w-0 flex-1 [overflow-wrap:anywhere]")}
        />
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-xs",
            scene.audioFresh ? "border-emerald-500/30 text-emerald-700 dark:text-emerald-300" : "border-amber-500/40 text-amber-700 dark:text-amber-300"
          )}
        >
          {audioLabel}
        </span>
        <Button type="button" variant="ghost" size="icon-xs" aria-label="Xóa cảnh" disabled={disabled} onClick={() => run(() => deletePhiloSceneAction(videoId, scene.id))}>
          <Trash2 className="size-4" />
        </Button>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className={cn("relative shrink-0", aspect === "9:16" ? "w-32 sm:w-40" : "w-48 sm:w-64")}>
          {scene.imageAssetId ? (
            <button type="button" onClick={() => setViewOpen(true)} title="Xem ảnh lớn và prompt" className="relative block w-full overflow-hidden rounded-lg border border-border">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/studio/assets/${scene.imageAssetId}`} alt={`Ảnh cảnh ${scene.position + 1}`} className={cn("w-full object-cover", aspect === "9:16" ? "aspect-[9/16]" : "aspect-video")} />
              {scene.imageCreatedAt && (
                <span className="absolute bottom-0 right-0 rounded-tl bg-black/60 px-1 py-0.5 text-[10px] leading-none text-white">
                  {new Date(scene.imageCreatedAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}
                </span>
              )}
            </button>
          ) : (
            <div className={cn("flex w-full items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground", aspect === "9:16" ? "aspect-[9/16]" : "aspect-video")}>Chưa có ảnh</div>
          )}
          {scene.imageStale && (
            <span className="absolute left-1 top-1 rounded bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-medium text-black" title="Ảnh không còn khớp mô tả, preset hoặc bố cục hiện tại. Cần tạo lại trước khi render.">Ảnh cũ</span>
          )}
          {scene.imageHistory.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1" aria-label="Các phiên bản ảnh cũ">
              <History className="size-3.5 text-muted-foreground" aria-hidden />
              {scene.imageHistory.map((h, i) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setCompareId(h.id)}
                  title={`Bản cũ ${i + 1} · ${new Date(h.assetCreatedAt ?? h.createdAt).toLocaleString("vi-VN")}`}
                  className="overflow-hidden rounded border border-border hover:ring-1 hover:ring-primary"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/studio/assets/${h.assetId}`} alt={`Ảnh cũ ${i + 1}`} loading="lazy" className="size-9 object-cover" />
                </button>
              ))}
            </div>
          )}
          {scene.imageAssetId && (
            <Button type="button" variant="outline" size="xs" className="mt-1.5 w-full" onClick={() => setViewOpen(true)}>
              <FileText className="size-3.5" /> Show prompt
            </Button>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
        {scene.audioUrl && (
        <SceneAudioPlayer key={`${scene.audioUrl}-${scene.audioDurationMs}`} src={scene.audioUrl} cues={scene.audioCues} />
        )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ""
                if (!file) return
                const fd = new FormData()
                fd.set("file", file)
                run(() => uploadSceneImageAction(videoId, scene.id, fd))
              }}
            />
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => fileRef.current?.click()}>
              <ImageUp className="size-4" /> {scene.imageAssetId ? "Đổi ảnh" : "Tải ảnh lên"}
            </Button>
            {styles.length > 0 && (
              <StylePicker
                styles={styles}
                moods={moods}
                presets={presets}
                value={scene.styleId ?? null}
                moodValue={scene.visualMoodId ?? null}
                presetValue={scene.visualPresetId ?? null}
                disabled={disabled}
                title={`Style ảnh cảnh ${scene.position + 1}`}
                emptyLabel={resolvedStyle ? `Theo video: ${resolvedStyle.name}` : "Chọn style"}
                inheritLabel="Theo style của video"
                onChange={(id) => run(() => setSceneStyleAction(videoId, scene.id, id))}
                onMoodChange={(id) => run(() => setSceneVisualDirectionAction(videoId, scene.id, { moodId: id, presetId: null }))}
                onPresetChange={(id) => run(() => setSceneVisualDirectionAction(videoId, scene.id, { presetId: id }))}
              />
            )}
            {scene.position > 0 && (
              <TransitionPicker
                value={scene.transition ?? null}
                disabled={disabled}
                inheritLabel="Theo video"
                resolvedName={videoTransitionName}
                onChange={(id) => run(() => setSceneTransitionAction(videoId, scene.id, id))}
              />
            )}
            <Button type="button" variant="outline" size="sm" disabled={disabled || dirty} title={dirty ? "Lưu cảnh trước khi tạo ảnh" : undefined} onClick={() => run(() => requestImagesAction(videoId, [scene.id]))}>
              <Sparkles className="size-4" /> Tạo ảnh AI
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={disabled || dirty || !voiceReady} title={dirty ? "Lưu cảnh trước khi đọc giọng" : undefined} onClick={() => run(() => requestTtsAction(videoId, [scene.id]))}>
              <Mic className="size-4" /> Đọc cảnh này
            </Button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <span className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]"><b className="font-medium text-foreground">Lời đọc</b> · <span className="line-clamp-2">{narration || "—"}</span></span>
        <span className="line-clamp-1 max-w-48 [overflow-wrap:anywhere]"><b className="font-medium text-foreground">Mô tả hình</b> · {visual || "—"}</span>
        <span><b className="font-medium text-foreground">Trích dẫn</b> · {quotes.length}{missing.length > 0 && <span className="text-destructive"> (⚠ {missing.length} lỗi)</span>}</span>
        <span><b className="font-medium text-foreground">Chuyển động</b> · zoom {motion.zoom[0]}→{motion.zoom[1]}, {PAN_LABEL[motion.pan]}</span>
        {dirty && <span className="rounded-full border border-amber-500/40 px-2 py-0.5 text-amber-700 dark:text-amber-300">Chưa lưu</span>}
        <Button type="button" variant="outline" size="xs" className="ml-auto" onClick={() => setEditOpen(true)}>
          <Pencil className="size-3.5" /> Sửa chi tiết
        </Button>
      </div>
      {!editOpen &&
        missing.map((t) => (
          <p key={t} role="alert" className="flex items-start gap-1.5 text-xs text-destructive [overflow-wrap:anywhere]">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            Câu trích dẫn không có trong lời đọc: &ldquo;{t}&rdquo;
          </p>
        ))}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto p-5 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Sửa chi tiết cảnh {scene.position + 1}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
      <label className="block space-y-1 text-xs text-muted-foreground">
        Lời đọc
        <textarea value={narration} onChange={(e) => setNarration(e.target.value)} disabled={disabled} rows={4} className="w-full rounded-lg border border-input bg-background p-2 text-sm text-foreground [overflow-wrap:anywhere]" />
      </label>
      <label className="block space-y-1 text-xs text-muted-foreground">
        Mô tả ảnh
        <textarea value={visual} onChange={(e) => setVisual(e.target.value)} disabled={disabled} rows={2} className="w-full rounded-lg border border-input bg-background p-2 text-sm text-foreground [overflow-wrap:anywhere]" />
      </label>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Câu trích dẫn</span>
          <Button type="button" variant="ghost" size="xs" disabled={disabled} onClick={() => setQuotes((q) => [...q, { text: "", status: "composed" }])}>
            <Plus className="size-3.5" /> Thêm câu
          </Button>
        </div>
        {quotes.map((q, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_11rem_1fr_auto]">
            <input aria-label="Câu trích dẫn" value={q.text} onChange={(e) => setQuote(i, { text: e.target.value })} disabled={disabled} className={inputClass} />
            <div className="relative">
              <select aria-label="Trạng thái trích dẫn" value={q.status} onChange={(e) => setQuote(i, { status: e.target.value as StoredQuote["status"] })} disabled={disabled} className={selectClass}>
                {Object.entries(QUOTE_STATUS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 size-4 text-muted-foreground" />
            </div>
            <input aria-label="Nguồn" placeholder="Nguồn" value={q.source ?? ""} onChange={(e) => setQuote(i, { source: e.target.value })} disabled={disabled} className={inputClass} />
            <Button type="button" variant="ghost" size="icon-xs" aria-label="Xóa câu trích" disabled={disabled} onClick={() => setQuotes((qs) => qs.filter((_, k) => k !== i))}>
              <X className="size-4" />
            </Button>
          </div>
        ))}
        {missing.map((t) => (
          <p key={t} role="alert" className="flex items-start gap-1.5 text-xs text-destructive [overflow-wrap:anywhere]">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            Câu trích dẫn không có trong lời đọc: &ldquo;{t}&rdquo;
          </p>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <label className="space-y-1 text-xs text-muted-foreground">
          Zoom từ
          <input type="number" step="0.01" min={1} max={1.15} value={motion.zoom[0]} onChange={(e) => setMotion({ ...motion, zoom: [Number(e.target.value), motion.zoom[1]] })} disabled={disabled} className={inputClass} />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Zoom đến
          <input type="number" step="0.01" min={1} max={1.15} value={motion.zoom[1]} onChange={(e) => setMotion({ ...motion, zoom: [motion.zoom[0], Number(e.target.value)] })} disabled={disabled} className={inputClass} />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Pan
          <div className="relative">
            <select value={motion.pan} onChange={(e) => setMotion({ ...motion, pan: e.target.value as typeof motion.pan })} disabled={disabled} className={selectClass}>
              {PAN_VALUES.map((p) => (
                <option key={p} value={p}>{PAN_LABEL[p]}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 size-4 text-muted-foreground" />
          </div>
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Đuôi (khung)
          <input type="number" min={0} max={300} value={tail} onChange={(e) => setTail(Number(e.target.value))} disabled={disabled} className={inputClass} />
        </label>
        <label className="flex items-end gap-2 pb-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={motion.tick} onChange={(e) => setMotion({ ...motion, tick: e.target.checked })} disabled={disabled} />
          Tiếng tích tắc
        </label>
      </div>

          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" disabled={!dirty || disabled} onClick={resetEdits}>Hoàn tác</Button>
            <Button
              type="button"
              size="sm"
              disabled={disabled || !dirty}
              onClick={() =>
                start(async () => {
                  const res = await updatePhiloSceneAction(videoId, scene.id, { name, narration, visual, quotes, motion, tailFrames: tail })
                  if (res.ok) setEditOpen(false)
                  onDone(res.ok ? undefined : actionErrorText(res.code ?? "UNKNOWN"))
                })
              }
            >
              Lưu cảnh
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={compare !== null} onOpenChange={(o) => !o && setCompareId(null)}>
        <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto p-5 sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>So sánh ảnh cảnh {scene.position + 1}</DialogTitle>
          </DialogHeader>
          {compare && (
            <>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Hiện tại", id: scene.imageAssetId },
                  { label: `Bản cũ · ${new Date(compare.assetCreatedAt ?? compare.createdAt).toLocaleString("vi-VN")}`, id: compare.assetId },
                ].map((c) => (
                  <figure key={c.label} className="space-y-1">
                    <figcaption className="text-xs font-medium text-muted-foreground">{c.label}</figcaption>
                    {c.id ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/studio/assets/${c.id}`} alt={c.label} className="max-h-[60vh] w-full rounded-lg border border-border object-contain" />
                    ) : (
                      <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">Chưa có ảnh</div>
                    )}
                  </figure>
                ))}
              </div>
              <PromptRecord locale={locale} label={locale === "vi" ? "Prompt thực tế — ảnh lịch sử" : "Actual prompt — historical image"} prompt={compare.prompt} />
              <Button
                type="button"
                disabled={disabled}
                onClick={() => {
                  const id = compare.id
                  setCompareId(null)
                  run(() => restoreSceneImageAction(videoId, scene.id, id))
                }}
              >
                Dùng bản này (ảnh hiện tại chuyển vào lịch sử)
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
      <PromptRecord locale={locale} label={locale === "vi" ? "Prompt dự kiến — từ mô tả đã lưu" : "Preview prompt — saved visual"} prompt={buildImagePrompt(scene.visual, resolvedStyle, aspect, frameRatio(layout, aspect))} />
      {scene.imageAssetId && <PromptRecord locale={locale} label={locale === "vi" ? "Prompt thực tế — ảnh hiện tại" : "Actual prompt — current image"} prompt={scene.imagePrompt} />}
      {scene.imageAssetId ? (
        <Dialog open={viewOpen} onOpenChange={setViewOpen}>
          <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-3xl p-5">
            <DialogHeader>
              <DialogTitle>Ảnh cảnh {scene.position + 1}</DialogTitle>
            </DialogHeader>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/studio/assets/${scene.imageAssetId}`} alt={`Ảnh cảnh ${scene.position + 1}`} className="mx-auto max-h-[65vh] w-auto rounded-lg border border-border object-contain" />
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Prompt thực tế — ảnh hiện tại</p>
              <pre className="whitespace-pre-wrap rounded-lg border border-border bg-muted p-2 text-xs text-foreground [overflow-wrap:anywhere]">{scene.imagePrompt ?? "Chưa ghi nhận prompt gốc (ảnh tải lên hoặc ảnh cũ)."}</pre>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </li>
  )
}
