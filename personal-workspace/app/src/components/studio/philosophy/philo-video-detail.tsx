"use client"

import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, ChevronsDownUp, ChevronsUpDown, Download, ExternalLink, ImageUp, FileText, LoaderCircle, Music, Play, Plus, Sparkles, StopCircle, Trash2, Mic, X, Send } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { cancelDemoRender, deleteDemoRender, requestDemoRender } from "@/modules/studio/demo-actions"
import {
  addPhiloSceneAction,
  removeMusicAction,
  selectMusicTrackAction,
  reorderPhiloScenesAction,
  setPhiloVoiceAction,
  setVisualDirectionAction,
  uploadMusicAction,
} from "@/modules/studio/philosophy/media-actions"
import { speedRange, VoicePicker } from "@/components/studio/voice-picker"
import type { VoiceView } from "@/modules/studio/philosophy/voices"
import type { PhiloDetailData, PhiloStage } from "@/modules/studio/philosophy/player-data"
import { requestImagesAction } from "@/modules/studio/philosophy/image-actions"
import { requestTtsAction } from "@/modules/studio/philosophy/tts-actions"
import { DEFAULT_MUSIC_OPTIONS, pixabayMusicUrl } from "@/modules/studio/philosophy/script-schema"
import { PhiloCaptionPanel } from "./philo-caption-panel"
import { MusicPreview } from "./music-preview"
import { PhiloPlayer } from "./philo-player"
import { PhiloSceneCard, actionErrorText } from "./philo-scene-card"
import { LayoutPicker } from "./layout-picker"
import { StylePicker } from "./style-picker"
import { TransitionPicker } from "./transition-picker"
import { DEFAULT_TRANSITION } from "@/modules/studio/remotion/transitions"
import { setMusicVolumeAction, setOutroEnabledAction, setVideoLayoutAction, setVideoStyleAction, setVideoTransitionAction, uploadOutroImageAction } from "@/modules/studio/philosophy/media-actions"
import type { MusicTrackView } from "@/modules/studio/philosophy/music-tracks"
import type { CombinationPresetView, MoodView, StyleView } from "@/modules/studio/philosophy/styles"
import type { TikTokAccountView } from "@/modules/studio/tiktok-accounts"
import { createTikTokPublishIntent, type TikTokPublishMode } from "@/modules/studio/tiktok-publish-actions"
import { useAutoRefresh } from "@/components/studio/list-auto-refresh"

const STAGES: Array<{ id: PhiloStage; label: string }> = [
  { id: "writing", label: "Viết kịch bản" },
  { id: "review", label: "Duyệt kịch bản" },
  { id: "preparing", label: "Chuẩn bị ảnh và giọng" },
  { id: "ready", label: "Sẵn sàng render" },
  { id: "rendering", label: "Đang render" },
  { id: "rendered", label: "Đã render" },
]

const JOB_LABEL: Record<string, string> = {
  philo_script: "Đang viết kịch bản",
  philo_tts: "Đang đọc giọng",
  philo_image: "Đang tạo ảnh AI",
  muse_demo_render: "Đang render video",
}

function renderErrorText(error: { code: string; position?: number }): string {
  const at = error.position != null ? ` (cảnh ${error.position + 1})` : ""
  const map: Record<string, string> = {
    SCENE_MISSING_IMAGE: "Còn cảnh chưa có ảnh",
    SCENE_MISSING_AUDIO: "Còn cảnh chưa đọc giọng",
    STALE_IMAGE: "Có ảnh không còn khớp mô tả hoặc preset hiện tại; hãy tạo lại hoặc tải ảnh lên",
    STALE_AUDIO: "Có cảnh cần đọc lại giọng",
    CUES_TEXT_MISMATCH: "Mốc thời gian không khớp lời đọc, hãy đọc lại cảnh",
    QUOTE_NOT_IN_NARRATION: "Có câu trích dẫn không nằm trong lời đọc",
    ASSET_FILE_NOT_FOUND: "Thiếu file ảnh hoặc audio trên đĩa",
    NO_SCENES: "Video chưa có cảnh nào",
  }
  return map[error.code] ? `${map[error.code]}${at}.` : actionErrorText(error.code)
}

export function PhiloVideoDetail({ data, locale = "vi", voices = [], styles = [], moods = [], presets = [], musicTracks = [], tiktokAccounts = [] }: { data: PhiloDetailData; locale?: "vi" | "en"; voices?: VoiceView[]; styles?: StyleView[]; moods?: MoodView[]; presets?: CombinationPresetView[]; musicTracks?: MusicTrackView[]; tiktokAccounts?: TikTokAccountView[] }) {
  const router = useRouter()
  const { video, scenes, stage, activeJob, lastJobError, demos, playerProps } = data
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const musicRef = useRef<HTMLInputElement>(null)
  const [musicOpen, setMusicOpen] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [musicSituation, setMusicSituation] = useState("all")
  const [vol, setVol] = useState(Math.round(video.musicVolume * 100))
  const [rawOpen, setRawOpen] = useState(false)
  const [viewDemoId, setViewDemoId] = useState<string | null>(null)
  // Giống Muse: thu gọn = một cảnh đang chọn + danh sách thả xuống; mở rộng = mọi cảnh.
  const [expanded, setExpanded] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [publishOpen, setPublishOpen] = useState(false)
  const [publishAccountId, setPublishAccountId] = useState(tiktokAccounts.find((a) => a.isDefault)?.id ?? tiktokAccounts[0]?.id ?? "")

  // Tiến độ job: làm mới dữ liệu máy chủ mỗi 2 giây khi còn job chạy (cùng cách JobStatus).
  const busy = Boolean(activeJob)
  useAutoRefresh(busy, 2000)

  const locked = busy || pending
  const outroFileRef = useRef<HTMLInputElement>(null)
  const voiceReady = Boolean(video.voiceId)
  const speedLimits = speedRange(voices.find((v) => v.id === video.voiceId)?.engine)
  const speedHint = speedLimits.max < 2 ? ` (${speedLimits.min}–${speedLimits.max})` : ""
  const allQuotes = scenes.flatMap((s) => s.quotes)
  const missingImages = scenes.filter((s) => s.visual.trim() && (!s.imageAssetId || s.imageStale)).length
  const staleImages = scenes.filter((s) => s.imageStale).length
  const needAudio = scenes.filter((s) => !s.audioFresh).length
  const latestDemo = demos[0] ?? null
  const doneDemo = demos.find((d) => d.status === "completed") ?? null
  const canRender = stage === "ready" || stage === "rendered"

  const after = (res: { ok: boolean; code?: string }) => {
    setError(res.ok ? null : actionErrorText(res.code ?? "UNKNOWN"))
    router.refresh()
  }
  const act = (fn: () => Promise<{ ok: boolean; code?: string }>) => start(async () => after(await fn()))

  const reorder = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= scenes.length || to >= scenes.length) return
    const ids = scenes.map((s) => s.id)
    ids.splice(to, 0, ids.splice(from, 1)[0])
    act(() => reorderPhiloScenesAction(video.id, ids))
  }
  const activeScene = scenes.find((s) => s.id === activeId) ?? scenes[0]

  const render = () =>
    start(async () => {
      const res = await requestDemoRender(video.id)
      if (!res.ok) setError(renderErrorText(res.error))
      else setError(null)
      router.refresh()
    })

  const prepareTikTokPublish = (mode: TikTokPublishMode) => start(async () => {
    if (!doneDemo || !publishAccountId) return
    const result = await createTikTokPublishIntent({ videoId: video.id, demoRenderId: doneDemo.id, accountId: publishAccountId, mode })
    if (!result.ok) setError(result.code === "STALE_RENDER" ? "Bản render đã cũ; hãy render lại trước khi đăng TikTok." : result.code === "DUPLICATE" ? "Đã có yêu cầu đăng cho bản render và tài khoản này." : result.code === "INVALID_ACCOUNT" ? "Tài khoản TikTok chưa đăng nhập hoặc không hợp lệ." : "Video chưa sẵn sàng để chuẩn bị đăng TikTok.")
    else { setPublishOpen(false); setError(mode === "post" ? "Đã xếp hàng đăng TikTok. Chrome sẽ upload, kiểm tra bản quyền rồi đăng bài." : "Đã xếp hàng tạo bản nháp TikTok. Chrome sẽ upload, kiểm tra bản quyền rồi lưu nháp.") }
    router.refresh()
  })

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-border bg-card p-3">
        <h1 className="text-lg font-semibold [overflow-wrap:anywhere]">{video.name}</h1>
        <ol className="flex flex-wrap gap-1.5 text-xs" aria-label="Tiến trình">
          {STAGES.map((s) => (
            <li
              key={s.id}
              aria-current={s.id === stage ? "step" : undefined}
              className={cn(
                "rounded-full border px-2.5 py-1",
                s.id === stage ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border text-muted-foreground"
              )}
            >
              {s.label}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <label htmlFor="philo-voice">Giọng đọc:</label>
          <VoicePicker
            id="philo-voice"
            voices={voices}
            language={video.language}
            value={video.voiceId}
            fallbackLabel={video.voiceName}
            disabled={locked}
            placeholder="-- Chưa chọn --"
            onChange={(id) => act(() => setPhiloVoiceAction(video.id, id))}
          />
          <label htmlFor="philo-voice-speed">Tốc độ{speedHint}:</label>
          <input
            id="philo-voice-speed"
            key={video.voiceSpeed ?? 1}
            type="number"
            min={speedLimits.min}
            max={speedLimits.max}
            step={0.05}
            defaultValue={video.voiceSpeed ?? 1}
            disabled={locked || !voiceReady}
            onBlur={(e) => {
              const n = Number(e.target.value)
              if (n !== (video.voiceSpeed ?? 1) && video.voiceId) act(() => setPhiloVoiceAction(video.id, video.voiceId!, n))
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="h-8 w-20 rounded-md border border-input bg-background px-2 text-sm text-foreground"
          />
          {styles.length > 0 && (
            <>
              <span>Style ảnh:</span>
              <StylePicker
                styles={styles}
                moods={moods}
                presets={presets}
                value={video.styleId}
                moodValue={video.meta?.visualMoodId ?? null}
                presetValue={video.meta?.visualPresetId ?? null}
                disabled={locked}
                title="Style ảnh cho video"
                emptyLabel="Chọn style"
                inheritLabel="Không dùng style"
                allowApplyAll
                onChange={(id, all) => act(() => setVideoStyleAction(video.id, id, all))}
                onMoodChange={(id) => act(() => setVisualDirectionAction(video.id, { moodId: id, presetId: null }))}
                onPresetChange={(id) => act(() => setVisualDirectionAction(video.id, { presetId: id }))}
              />
            </>
          )}
          <span>Bố cục:</span>
          <LayoutPicker value={video.layout} disabled={locked} onChange={(id) => act(() => setVideoLayoutAction(video.id, id))} />
          <span>Chuyển cảnh:</span>
          <TransitionPicker
            value={video.transition ?? DEFAULT_TRANSITION}
            disabled={locked}
            onChange={(id) => {
              if (id) act(() => setVideoTransitionAction(video.id, id))
            }}
          />
          {voices.length === 0 && <span>Chưa có giọng bật. Vào Cài đặt → Giọng, bật nguồn và từng giọng muốn dùng.</span>}
        </div>
        {activeJob && (() => {
          const pr = activeJob.progress
          const pct = pr && pr.total > 0 ? Math.round(((pr.done + pr.failed) / pr.total) * 100) : null
          return (
            <div role="status" className="space-y-1.5 text-sm">
              <p className="flex flex-wrap items-center gap-x-2">
                <LoaderCircle className="size-4 animate-spin" />
                {JOB_LABEL[activeJob.type] ?? "Đang xử lý"}
                {pr ? ` · ${pr.done}/${pr.total} hoàn thành` : ""}
                {pr && pr.failed > 0 ? <span className="text-destructive"> · {pr.failed} lỗi</span> : null}
              </p>
              {pct !== null && (
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                </div>
              )}
            </div>
          )
        })()}
        {(error || (!activeJob && lastJobError)) && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-sm text-destructive [overflow-wrap:anywhere]">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {error ?? (lastJobError === "CIT_UNAVAILABLE" ? "Lần đọc giọng trước thất bại vì không kết nối được CIT. Sau khi bật dịch vụ, bấm đọc giọng lại. Lỗi này không ảnh hưởng việc chọn style ảnh." : /^(IMAGE_|NO_IMAGE_MODEL|NO_VISUAL|FILE_TOO_LARGE|INVALID_IMAGE)/.test(lastJobError ?? "") ? actionErrorText(lastJobError ?? "") : `Tác vụ gần nhất lỗi: ${lastJobError}`)}
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={locked || !voiceReady || needAudio === 0} onClick={() => act(() => requestTtsAction(video.id))}>
              <Mic className="size-4" /> Đọc giọng các cảnh còn thiếu{needAudio ? ` (${needAudio})` : ""}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={locked || missingImages === 0} onClick={() => act(() => requestImagesAction(video.id))}>
              <Sparkles className="size-4" /> {staleImages ? "Tạo lại ảnh không còn khớp" : "Tạo ảnh AI các cảnh thiếu"}{missingImages ? ` (${missingImages})` : ""}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => act(() => addPhiloSceneAction(video.id, scenes.length - 1))}>
              <Plus className="size-4" /> Thêm cảnh
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
              {expanded ? <ChevronsDownUp className="size-4" /> : <ChevronsUpDown className="size-4" />}
              {expanded ? "Thu gọn" : "Mở rộng tất cả cảnh"}
            </Button>
            {!expanded && scenes.length > 0 && (
              <select
                aria-label="Chọn cảnh"
                value={activeScene?.id ?? ""}
                onChange={(e) => setActiveId(e.target.value)}
                className="h-8 min-w-0 max-w-full rounded-md border border-input bg-background px-2 text-sm dark:[color-scheme:dark] [color-scheme:light]"
              >
                {scenes.map((s, i) => (
                  <option key={s.id} value={s.id}>{`Cảnh ${i + 1}: ${s.name || s.narration}`.slice(0, 60)}</option>
                ))}
              </select>
            )}
          </div>
          <ul className="space-y-3">
            {scenes.map((s) => (expanded || s.id === activeScene?.id) && (
              <PhiloSceneCard
                key={`${s.id}:${s.position}`}
                videoId={video.id}
                locale={locale}
                scene={s}
                locked={locked}
                voiceReady={voiceReady}
                styles={styles}
                moods={moods}
                presets={presets}
                aspect={video.aspect}
                layout={video.layout}
                videoStyleId={video.styleId}
                videoTransition={video.transition ?? DEFAULT_TRANSITION}
                onReorder={expanded ? reorder : undefined}
                onDone={(err) => {
                  setError(err ?? null)
                  router.refresh()
                }}
              />
            ))}
          </ul>
          <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
            {video.outroEnabled && video.outroAssetId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/studio/assets/${video.outroAssetId}`} alt="Cảnh kết" className="h-24 w-16 rounded object-cover" />
            ) : (
              <div className="flex h-24 w-16 items-center justify-center rounded border border-dashed border-border text-center text-xs text-muted-foreground">{video.outroEnabled ? "Chưa có" : "Đã xóa"}</div>
            )}
            <div className="min-w-0 flex-1 space-y-2 text-sm">
              <p className="font-medium">Cảnh kết thương hiệu (cuối video, 3 giây, không giọng)</p>
              {video.outroEnabled ? (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => act(() => requestImagesAction(video.id, []))}>
                    <Sparkles className="size-4" /> {video.outroAssetId ? "Tạo lại ảnh" : "Tạo ảnh"}
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => outroFileRef.current?.click()}>
                    <ImageUp className="size-4" /> {video.outroAssetId ? "Đổi ảnh" : "Tải ảnh lên"}
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => act(() => setOutroEnabledAction(video.id, false))}>
                    <Trash2 className="size-4" /> Xóa cảnh kết
                  </Button>
                </div>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">Video không có cảnh kết thương hiệu.</p>
                  <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => act(() => setOutroEnabledAction(video.id, true))}>
                    <Plus className="size-4" /> Thêm lại cảnh kết
                  </Button>
                </>
              )}
              <input
                ref={outroFileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ""
                  if (!file) return
                  const fd = new FormData()
                  fd.set("file", file)
                  act(() => uploadOutroImageAction(video.id, fd))
                }}
              />
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="space-y-3 rounded-xl border border-border bg-card p-3">
            {playerProps ? (
              <PhiloPlayer props={playerProps} />
            ) : (
              <p className="text-sm text-muted-foreground">Player hiện khi mọi cảnh đã có ảnh và giọng đọc còn mới.</p>
            )}
            <Button type="button" className="w-full" disabled={locked || !canRender} onClick={render}>
              <Play className="size-4" /> Render
            </Button>
            {latestDemo && (latestDemo.status === "queued" || latestDemo.status === "rendering") && (
              <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => act(async () => {
                const r = await cancelDemoRender(video.id, latestDemo.id)
                return r.ok ? r : { ok: false, code: r.code }
              })}>
                <StopCircle className="size-4" /> Hủy render ({latestDemo.progress}%)
              </Button>
            )}
            {latestDemo?.status === "failed" && latestDemo.error && (
              <p role="alert" className="text-xs text-destructive [overflow-wrap:anywhere]">Render lỗi: {latestDemo.error}</p>
            )}
            {doneDemo && (
              <a
                href={`/api/studio/demos/${doneDemo.id}?download=1`}
                download
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-border text-sm hover:bg-muted"
              >
                <Download className="size-4" /> Tải MP4
              </a>
            )}
            <Button type="button" variant="outline" className="w-full" disabled={locked || !doneDemo || tiktokAccounts.length === 0} onClick={() => setPublishOpen(true)}>
              <Send className="size-4" /> {tiktokAccounts.length === 0 ? "Thêm tài khoản TikTok để đăng" : "Đăng TikTok"}
            </Button>
            <p className="text-[11px] text-muted-foreground">Nút này mới tạo publish intent và chụp caption/render; chưa mở script thao tác đăng.</p>
          </div>

          {demos.some((d) => d.status === "completed") && (
            <div className="space-y-2 rounded-xl border border-border bg-card p-3">
              <h2 className="text-sm font-medium">Các bản đã render</h2>
              <ul className="space-y-1.5">
                {demos.filter((d) => d.status === "completed").map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border p-2 text-xs">
                    <span className="min-w-0 flex-1 text-muted-foreground">
                      {new Date(d.createdAt).toLocaleString("vi-VN")} · bản kịch bản v{d.version}
                      {d.durationSeconds != null && ` · ${Math.round(d.durationSeconds)}s`}
                      {d.sizeBytes != null && ` · ${(d.sizeBytes / 1048576).toFixed(1)} MB`}
                    </span>
                    <Button type="button" size="xs" variant="outline" onClick={() => setViewDemoId(d.id)}>
                      <Play className="size-3.5" /> Xem
                    </Button>
                    <a
                      href={`/api/studio/demos/${d.id}?download=1`}
                      download
                      aria-label="Tải bản này"
                      className="inline-flex h-6 items-center rounded-md border border-border px-2 hover:bg-muted"
                    >
                      <Download className="size-3.5" />
                    </a>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      aria-label="Xóa bản này"
                      disabled={pending}
                      onClick={() => {
                        if (!window.confirm("Xóa bản render này? File MP4 sẽ bị xóa khỏi ổ đĩa.")) return
                        if (viewDemoId === d.id) setViewDemoId(null)
                        act(() => deleteDemoRender(video.id, d.id))
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Dialog open={viewDemoId !== null} onOpenChange={(o) => !o && setViewDemoId(null)}>
            <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-xl">
              <DialogHeader>
                <DialogTitle>Xem bản render</DialogTitle>
                <DialogDescription className="sr-only">Video MP4 đã render</DialogDescription>
              </DialogHeader>
              {viewDemoId && <video key={viewDemoId} controls autoPlay src={`/api/studio/demos/${viewDemoId}`} className="mx-auto max-h-[75vh] max-w-full rounded-lg bg-black" />}
            </DialogContent>
          </Dialog>

          <div className="space-y-2 rounded-xl border border-border bg-card p-3">
            <h2 className="text-sm font-medium">Nhạc nền</h2>
            <input
              ref={musicRef}
              type="file"
              accept="audio/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ""
                if (!file) return
                const fd = new FormData()
                fd.set("file", file)
                act(() => uploadMusicAction(video.id, fd))
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => musicRef.current?.click()}>
                <Music className="size-4" /> {video.musicAssetId ? "Đổi nhạc" : "Chọn file nhạc"}
              </Button>
              {musicTracks.length > 0 && (
                <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => setLibraryOpen(true)}>
                  <Music className="size-4" /> Nhạc có sẵn
                </Button>
              )}
              {video.meta ? (
                <Button type="button" variant="outline" size="sm" onClick={() => setMusicOpen(true)}>
                  <Music className="size-4" /> Gợi ý nhạc
                </Button>
              ) : null}
              {video.meta?.rawOutput ? (
                <Button type="button" variant="outline" size="sm" onClick={() => setRawOpen(true)}>
                  <FileText className="size-4" /> Xem output AI
                </Button>
              ) : null}
            </div>
            {video.musicAssetId && (
              <div className="flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 py-1 pl-3 pr-1 text-xs font-medium text-primary">
                <Music className="size-3.5" />
                <span className="flex-1">Đang dùng nhạc nền</span>
                <button
                  type="button"
                  disabled={locked}
                  aria-label="Bỏ nhạc nền"
                  title="Bỏ nhạc nền"
                  onClick={() => act(() => removeMusicAction(video.id))}
                  className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive disabled:opacity-50"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}
            {video.musicAssetId && (
              <label className="flex items-center gap-3 text-xs">
                <span className="shrink-0">Âm lượng</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={vol}
                  disabled={locked}
                  aria-label="Âm lượng nhạc nền"
                  onChange={(e) => setVol(Number(e.target.value))}
                  onPointerUp={() => act(() => setMusicVolumeAction(video.id, vol / 100))}
                  onKeyUp={() => act(() => setMusicVolumeAction(video.id, vol / 100))}
                  className="h-1.5 flex-1 accent-primary"
                />
                <span className="w-9 text-right tabular-nums text-muted-foreground">{vol}%</span>
              </label>
            )}
            <p className="text-xs text-muted-foreground">
              Chỉ dùng nhạc bạn có bản quyền hoặc giấy phép sử dụng. Tối đa 20 MB.
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-card p-3">
            <h2 className="text-sm font-medium">Caption TikTok</h2>
            <PhiloCaptionPanel videoId={video.id} meta={video.meta} quotes={allQuotes} locked={locked} language={video.language} />
          </div>
        </aside>
      </div>

      <Dialog open={libraryOpen} onOpenChange={setLibraryOpen}>
        <DialogContent className="max-h-[min(88vh,760px)] max-w-[calc(100%-1rem)] overflow-hidden p-4 sm:max-w-3xl sm:p-6">
          <DialogHeader>
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <DialogTitle>Nhạc nền có sẵn</DialogTitle>
                <DialogDescription className="mt-1 text-xs">Nghe thử rồi chọn bài phù hợp. Chưa kiểm tra giấy phép các bài này.</DialogDescription>
              </div>
              <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                {musicTracks.length} bài
              </span>
            </div>
          </DialogHeader>
          {(() => {
            const situations = Array.from(new Set(musicTracks.map((track) => track.situation).filter((value): value is string => Boolean(value))))
            const visibleTracks = musicSituation === "all"
              ? musicTracks
              : musicTracks.filter((track) => track.situation === musicSituation)
            return (
              <div className="flex min-h-0 flex-1 flex-col gap-3">
                <label className="flex items-center gap-2 text-sm">
                  <span className="shrink-0 font-medium">Tình huống</span>
                  <select
                    value={musicSituation}
                    onChange={(event) => setMusicSituation(event.target.value)}
                    className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm dark:[color-scheme:dark] [color-scheme:light]"
                  >
                    <option value="all">Tất cả tình huống ({musicTracks.length})</option>
                    {situations.map((situation) => (
                      <option key={situation} value={situation}>
                        {situation} ({musicTracks.filter((track) => track.situation === situation).length})
                      </option>
                    ))}
                  </select>
                </label>
                <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {visibleTracks.map((t) => (
                      <li key={t.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-3 text-sm shadow-sm">
                        <div className="min-w-0 space-y-1">
                          <p className="line-clamp-2 min-h-10 font-medium leading-5 [overflow-wrap:anywhere]" title={t.name}>{t.name}</p>
                          {t.situation ? (
                            <span className="inline-flex max-w-full rounded-full bg-muted px-2 py-0.5 text-[11px] leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                              {t.situation}
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">Chưa phân loại</span>
                          )}
                        </div>
                        <MusicPreview src={`/api/studio/music/${t.id}`} />
                        <Button type="button" size="sm" className="w-full" disabled={locked} onClick={() => { setLibraryOpen(false); act(() => selectMusicTrackAction(video.id, t.id)) }}>
                          Dùng bài này
                        </Button>
                      </li>
                    ))}
                  </ul>
                  {visibleTracks.length === 0 && <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Chưa có nhạc cho tình huống này.</p>}
                </div>
              </div>
            )
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={musicOpen} onOpenChange={setMusicOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md p-5">
          <DialogHeader>
            <DialogTitle>Gợi ý nhạc nền</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Link bài do AI nhớ nên có thể sai hoặc đã bị gỡ; luôn có thêm liên kết tìm kiếm theo từ khóa. Chọn bài, tải về rồi bấm &quot;Chọn file nhạc&quot;.
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-3">
            {(video.meta?.music?.length ? video.meta.music : DEFAULT_MUSIC_OPTIONS).map((m) => (
              <li key={m.query} className="rounded-lg border border-border p-3 text-sm">
                <p className="font-medium [overflow-wrap:anywhere]">{m.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground [overflow-wrap:anywhere]">{m.mood}</p>
                {m.url && (
                  <a
                    href={m.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 flex items-center gap-1 text-xs text-primary underline underline-offset-2 [overflow-wrap:anywhere]"
                  >
                    <ExternalLink className="size-3.5 shrink-0" /> Mở bài trên Pixabay
                  </a>
                )}
                <a
                  href={pixabayMusicUrl(m.query)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-xs text-primary underline underline-offset-2"
                >
                  <ExternalLink className="size-3.5" /> Tìm &quot;{m.query}&quot; trên Pixabay
                </a>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <Dialog open={rawOpen} onOpenChange={setRawOpen}>
        <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto p-5 sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Output AI trả về (lần tạo kịch bản gần nhất)</DialogTitle>
          </DialogHeader>
          <pre className="whitespace-pre-wrap rounded-lg border border-border bg-muted p-2 text-xs text-foreground [overflow-wrap:anywhere]">{video.meta?.rawOutput}</pre>
        </DialogContent>
      </Dialog>

      <Dialog open={publishOpen} onOpenChange={setPublishOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Chuẩn bị đăng TikTok</DialogTitle>
            <DialogDescription>Chọn tài khoản và cách xử lý video trên TikTok. Chrome sẽ giữ mở 30 giây sau khi kiểm tra bản quyền.</DialogDescription>
          </DialogHeader>
          <label className="space-y-1 text-sm">
            <span className="font-medium">Tài khoản TikTok</span>
            <select value={publishAccountId} onChange={(e) => setPublishAccountId(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 dark:[color-scheme:dark] [color-scheme:light]">
              {tiktokAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}{account.isDefault ? " (mặc định)" : ""}</option>)}
            </select>
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPublishOpen(false)}>Hủy</Button>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" disabled={pending || !publishAccountId || !doneDemo} onClick={() => prepareTikTokPublish("draft")}>{pending ? "Đang chuẩn bị…" : "Tạo bản nháp"}</Button>
              <Button type="button" disabled={pending || !publishAccountId || !doneDemo} onClick={() => prepareTikTokPublish("post")}>{pending ? "Đang chuẩn bị…" : "Đăng luôn"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
