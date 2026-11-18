"use client"

import { useEffect, useState, useTransition } from "react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Film,
  History,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  Sparkles,
  StopCircle,
  Video,
  XCircle,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  cancelDemoRender,
  requestDemoRender,
  type VideoPlayerData,
} from "@/modules/studio/demo-actions"
import { MuseStitchedComposition } from "@/modules/studio/remotion/MuseStitchedComposition"

// Dynamic import for Remotion Player with SSR disabled
const RemotionPlayer = dynamic(
  () => import("@remotion/player").then((mod) => mod.Player),
  {
    ssr: false,
    loading: () => (
      <div className="flex aspect-video w-full items-center justify-center rounded-lg bg-black/90 text-sm text-muted-foreground">
        <LoaderCircle className="mr-2 size-5 animate-spin text-primary" />
        <span>Đang nạp trình phát...</span>
      </div>
    ),
  }
)

interface VideoPlayerCardProps {
  videoId: string
  videoName: string
  playerData: VideoPlayerData
  locale: Locale
}

export function VideoPlayerCard({
  videoId,
  videoName,
  playerData,
  locale,
}: VideoPlayerCardProps) {
  const router = useRouter()
  const isVi = locale === "vi"
  const [isPending, startTransition] = useTransition()
  const [actionError, setActionError] = useState<string | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [activeTab, setActiveTab] = useState<"player" | "rendered">("player")

  const {
    eligibility,
    latestDemo,
    demoHistory,
    scenesForPlayer,
    subtitles,
    musicUrl,
    musicVolume,
    aspect,
    width,
    height,
    fps,
    totalFrames,
  } = playerData

  const completedDemos = demoHistory.filter((d) => d.status === "completed")
  const [selectedDemoId, setSelectedDemoId] = useState<string | null>(
    () => completedDemos[0]?.id ?? null
  )

  const activeCompletedDemo =
    (selectedDemoId ? completedDemos.find((d) => d.id === selectedDemoId) : null) ??
    completedDemos[0] ??
    null

  const isRendering =
    latestDemo && (latestDemo.status === "queued" || latestDemo.status === "rendering")

  // Tự động poll trạng thái render mỗi 2 giây khi có job queued hoặc rendering
  useEffect(() => {
    if (!isRendering) return
    const timer = setInterval(() => {
      router.refresh()
    }, 2000)
    return () => clearInterval(timer)
  }, [isRendering, router])

  const handleStartRender = () => {
    setActionError(null)
    startTransition(async () => {
      const res = await requestDemoRender(videoId)
      if (!res.ok) {
        if ("code" in res.error) {
          if (res.error.code === "BUSY") {
            setActionError(
              isVi
                ? "Có tác vụ khác đang chạy trên video này. Vui lòng chờ."
                : "Another job is currently running on this video."
            )
          } else if (res.error.code === "SCENE_MISSING_CLIP") {
            setActionError(
              isVi
                ? `Cảnh ${res.error.position ?? ""} chưa có clip được chọn.`
                : `Scene ${res.error.position ?? ""} has no selected clip.`
            )
          } else if (res.error.code === "STALE_CLIP") {
            setActionError(
              isVi
                ? `Cảnh ${res.error.position ?? ""} có kịch bản đã đổi hoặc clip cũ.`
                : `Scene ${res.error.position ?? ""} clip is stale.`
            )
          } else if (res.error.code === "CLIP_FILE_NOT_FOUND") {
            setActionError(
              isVi
                ? `File clip cảnh ${res.error.position ?? ""} không tồn tại trên hệ thống.`
                : `Clip file for scene ${res.error.position ?? ""} is missing.`
            )
          } else if (res.error.code === "ASSET_FILE_NOT_FOUND") {
            setActionError(
              isVi
                ? "Không tìm thấy file nhạc nền trên ổ đĩa. Hãy tải lại nhạc hoặc gỡ nhạc."
                : "Background music file is missing on disk. Re-upload the music or remove it."
            )
          } else if (res.error.code === "CLIP_METADATA_UNREADABLE") {
            setActionError(
              isVi
                ? `File clip cảnh ${res.error.position ?? ""} bị hỏng hoặc không đọc được thời lượng.`
                : `Clip file for scene ${res.error.position ?? ""} is corrupt or unreadable.`
            )
          } else {
            setActionError(
              isVi
                ? "Không thể bắt đầu render demo. Vui lòng thử lại."
                : "Failed to initiate demo render."
            )
          }
        }
      } else {
        router.refresh()
      }
    })
  }

  const handleCancelRender = () => {
    if (!latestDemo) return
    const targetId = latestDemo.jobId ?? latestDemo.id
    setActionError(null)
    startTransition(async () => {
      const res = await cancelDemoRender(videoId, targetId)
      if (!res.ok) {
        setActionError(
          isVi
            ? "Không thể hủy tác vụ render lúc này."
            : "Failed to cancel render job."
        )
      } else {
        router.refresh()
      }
    })
  }

  const formatBytes = (bytes: number | null) => {
    if (!bytes || bytes <= 0) return "--"
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  return (
    <Card className="border-border shadow-xs">
      <CardHeader className="p-4 sm:p-5 border-b border-border/60">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Film className="size-4.5 text-primary shrink-0" />
              <CardTitle className="text-base sm:text-lg font-bold">
                {isVi ? "Bản dựng & Render Demo" : "Timeline Preview & Demo Render"}
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-muted-foreground">
              {isVi
                ? `Xem trước video "${videoName}" ghép liền mạch từ các clip đã chọn theo thứ tự cảnh và xuất demo.`
                : `Preview "${videoName}" stitched scenes seamlessly and render a demo video.`}
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            {completedDemos.length > 0 && (
              <div className="flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab("player")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors",
                    activeTab === "player"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {isVi ? "Xem bản ghép (Player)" : "Stitched Player"}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("rendered")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors",
                    activeTab === "rendered"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {isVi ? "Xem video đã render" : "Rendered Output"}
                  {completedDemos.length > 1 && (
                    <span className="ml-1 rounded bg-primary/20 px-1 text-[10px] text-primary">
                      v{activeCompletedDemo?.version}
                    </span>
                  )}
                </button>
              </div>
            )}

            {!isRendering ? (
              <Button
                size="sm"
                onClick={handleStartRender}
                disabled={!eligibility.ok || isPending}
                className="gap-1.5 font-medium"
              >
                {isPending ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <Sparkles className="size-3.5" />
                )}
                <span>
                  {isVi ? "Render Demo" : "Render Demo"}
                </span>
              </Button>
            ) : (
              <Button
                variant="destructive"
                size="sm"
                onClick={handleCancelRender}
                disabled={isPending}
                className="gap-1.5"
              >
                <StopCircle className="size-3.5" />
                <span>{isVi ? "Hủy Render" : "Cancel Render"}</span>
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5 space-y-4">
        {actionError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Warning if composition is not ready */}
        {!eligibility.ok && (
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-300">
            <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div className="space-y-1">
              <p className="font-semibold">
                {isVi
                  ? "Bản dựng hiện tại chưa sẵn sàng để ghép video và render demo:"
                  : "Current timeline build is not ready to stitch and render demo:"}
              </p>
              <p>
                {eligibility.error.code === "NO_SCENES" &&
                  (isVi
                    ? "Video chưa có cảnh nào. Vui lòng tạo kịch bản trước."
                    : "Video has no scenes yet. Please draft a script first.")}
                {eligibility.error.code === "SCENE_MISSING_CLIP" &&
                  (isVi
                    ? `Cảnh số ${eligibility.error.position} chưa có clip được chọn.`
                    : `Scene ${eligibility.error.position} does not have a selected clip.`)}
                {eligibility.error.code === "STALE_CLIP" &&
                  (isVi
                    ? `Cảnh số ${eligibility.error.position} có kịch bản đã đổi hoặc clip cũ cần sinh lại.`
                    : `Scene ${eligibility.error.position} has changed prompt or needs re-generation.`)}
                {eligibility.error.code === "CLIP_FILE_NOT_FOUND" &&
                  (isVi
                    ? `Không tìm thấy file video của cảnh số ${eligibility.error.position} trên ổ đĩa.`
                    : `Video file for scene ${eligibility.error.position} is missing on disk.`)}
                {eligibility.error.code === "ASSET_FILE_NOT_FOUND" &&
                  (isVi
                    ? "Không tìm thấy file nhạc nền trên ổ đĩa. Hãy tải lại nhạc hoặc gỡ nhạc."
                    : "Background music file is missing on disk. Re-upload the music or remove it.")}
                {eligibility.error.code === "CLIP_METADATA_UNREADABLE" &&
                  (isVi
                    ? `Không thể đọc thời lượng hoặc file clip cảnh ${eligibility.error.position} bị lỗi/hỏng.`
                    : `Cannot read duration or clip file is corrupt for scene ${eligibility.error.position}.`)}
                {eligibility.error.code === "NEEDS_AUDIO" &&
                  (isVi
                    ? `Cảnh số ${eligibility.error.position} có lời thoại nhưng chưa có giọng đọc hoặc giọng đã cũ.`
                    : `Scene ${eligibility.error.position} has dialogue but is missing current voice audio.`)}
              </p>
            </div>
          </div>
        )}

        {/* Cảnh báo khi bản demo đã render thuộc về bản dựng cũ hoặc bản dựng hiện tại bị lỗi */}
        {activeCompletedDemo && (
          !eligibility.ok ? (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {isVi
                  ? `Bản demo v${activeCompletedDemo.version} đã render trước đó không còn phản ánh kịch bản hiện tại vì bản dựng đang chưa hợp lệ. Vui lòng khắc phục các cảnh báo trên trước khi tạo demo mới.`
                  : `Existing demo v${activeCompletedDemo.version} is out of sync because the current timeline build is invalid. Please resolve the warnings above before rendering an updated demo.`}
              </span>
            </div>
          ) : activeCompletedDemo.isStale ? (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {isVi
                  ? `Cảnh hoặc clip đã thay đổi kể từ bản demo v${activeCompletedDemo.version}. Bạn có thể bấm "Render Demo" để tạo bản mới.`
                  : `Scenes or clips have changed since demo v${activeCompletedDemo.version}. Click "Render Demo" to build an updated version.`}
              </span>
            </div>
          ) : null
        )}

        {/* Video Player Display Area */}
        {activeTab === "player" ? (
          eligibility.ok && scenesForPlayer.length > 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl bg-muted/20 p-2 sm:p-4 border border-border/60">
              <div
                className={cn(
                  "w-full overflow-hidden rounded-lg bg-black shadow-md border border-border/80",
                  aspect === "9:16"
                    ? "max-w-[320px] aspect-[9/16]"
                    : "max-w-3xl aspect-video"
                )}
              >
                <RemotionPlayer
                  component={MuseStitchedComposition as unknown as React.ComponentType<Record<string, unknown>>}
                  inputProps={{
                    scenes: scenesForPlayer,
                    subtitles,
                    musicUrl,
                    musicVolume,
                    aspect,
                    width,
                    height,
                    fps,
                    totalFrames,
                  }}
                  durationInFrames={totalFrames}
                  fps={fps}
                  compositionWidth={width}
                  compositionHeight={height}
                  style={{
                    width: "100%",
                    height: "100%",
                  }}
                  controls
                  loop={false}
                  autoPlay={false}
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 w-full max-w-3xl px-1 text-xs text-muted-foreground">
                <div className="flex items-center gap-3">
                  <span className="font-medium text-foreground">
                    {scenesForPlayer.length} {isVi ? "cảnh ghép" : "scenes"}
                  </span>
                  <span>•</span>
                  <span>
                    {isVi ? "Thời lượng:" : "Duration:"}{" "}
                    {(totalFrames / fps).toFixed(1)}s ({totalFrames} frames)
                  </span>
                  <span>•</span>
                  <span>{width}×{height} ({aspect})</span>
                </div>
                <div className="text-[11px] text-muted-foreground/80">
                  {isVi ? "Phát qua Remotion Player" : "Powered by Remotion Player"}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex aspect-video max-h-72 w-full flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 text-center p-6 text-xs text-muted-foreground">
              <Video className="size-8 mb-2 text-muted-foreground/60" />
              <p className="font-medium text-foreground/80">
                {isVi ? "Chưa thể nạp trình phát xem trước" : "Preview not available yet"}
              </p>
              <p className="mt-1 max-w-sm">
                {isVi
                  ? "Hãy đảm bảo tất cả cảnh đều có clip được chọn và file video đã sẵn sàng."
                  : "Ensure all scenes have selected clips and files are ready."}
              </p>
            </div>
          )
        ) : (
          /* Rendered Demo Video Player */
          activeCompletedDemo ? (
            <div className="flex flex-col items-center justify-center rounded-xl bg-muted/20 p-2 sm:p-4 border border-border/60">
              <div
                className={cn(
                  "w-full overflow-hidden rounded-lg bg-black shadow-md border border-border/80",
                  aspect === "9:16"
                    ? "max-w-[320px] aspect-[9/16]"
                    : "max-w-3xl aspect-video"
                )}
              >
                <video
                  key={activeCompletedDemo.id}
                  src={`/api/studio/demos/${activeCompletedDemo.id}`}
                  controls
                  preload="metadata"
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 w-full max-w-3xl px-1 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  {completedDemos.length > 1 ? (
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-foreground">
                        {isVi ? "Bản demo:" : "Demo:"}
                      </span>
                      <select
                        value={activeCompletedDemo.id}
                        onChange={(e) => setSelectedDemoId(e.target.value)}
                        aria-label={isVi ? "Chọn phiên bản demo" : "Select demo version"}
                        className="rounded border border-border bg-background px-2 py-0.5 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      >
                        {completedDemos.map((d) => (
                          <option key={d.id} value={d.id}>
                            v{d.version} ({formatBytes(d.sizeBytes)}{d.isStale ? (isVi ? " - bản cũ" : " - stale") : ""})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <span className="font-semibold text-foreground">
                      Demo v{activeCompletedDemo.version}
                    </span>
                  )}
                  <span>•</span>
                  <span>{formatBytes(activeCompletedDemo.sizeBytes)}</span>
                  <span>•</span>
                  <span>{activeCompletedDemo.durationSeconds?.toFixed(1) ?? "--"}s</span>
                  {activeCompletedDemo.isStale && (
                    <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                      {isVi ? "bản cũ" : "stale"}
                    </span>
                  )}
                </div>
                <a
                  href={`/api/studio/demos/${activeCompletedDemo.id}?download=1`}
                  download
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                >
                  <Download className="size-3.5 text-primary" />
                  <span>{isVi ? "Tải MP4" : "Download MP4"}</span>
                </a>
              </div>
            </div>
          ) : (
            <div className="flex aspect-video max-h-72 w-full flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 text-center p-6 text-xs text-muted-foreground">
              <Video className="size-8 mb-2 text-muted-foreground/60" />
              <p className="font-medium text-foreground/80">
                {isVi ? "Chưa có bản demo hoàn thành nào" : "No completed demo render yet"}
              </p>
            </div>
          )
        )}

        {/* Latest Demo Status Card */}
        {latestDemo && (
          <div className="rounded-lg border border-border/80 bg-card p-3 sm:p-4 text-xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-foreground">
                  {isVi ? "Bản Demo gần nhất:" : "Latest Demo:"} v{latestDemo.version}
                </span>

                {latestDemo.status === "completed" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <CheckCircle2 className="size-3" />
                    <span>{isVi ? "Hoàn thành" : "Ready"}</span>
                  </span>
                )}

                {isRendering && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400 border border-blue-500/20">
                    <LoaderCircle className="size-3 animate-spin" />
                    <span>
                      {latestDemo.status === "queued"
                        ? isVi ? "Đang chờ render" : "Queued"
                        : `${isVi ? "Đang render" : "Rendering"} ${latestDemo.progress}%`}
                    </span>
                  </span>
                )}

                {latestDemo.status === "failed" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive border border-destructive/20">
                    <XCircle className="size-3" />
                    <span>{isVi ? "Thất bại" : "Failed"}</span>
                  </span>
                )}

                {latestDemo.status === "cancelled" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground border border-border">
                    <RotateCcw className="size-3" />
                    <span>{isVi ? "Đã hủy" : "Cancelled"}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {latestDemo.status === "completed" && (
                  <a
                    href={`/api/studio/demos/${latestDemo.id}?download=1`}
                    download
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                  >
                    <Download className="size-3 text-primary" />
                    <span>{isVi ? "Tải video" : "Download"}</span>
                  </a>
                )}

                {demoHistory.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowHistory(!showHistory)}
                    className="h-7 text-xs gap-1"
                  >
                    <History className="size-3" />
                    <span>
                      {showHistory
                        ? isVi ? "Thu gọn lịch sử" : "Hide history"
                        : isVi ? `Lịch sử (${demoHistory.length})` : `History (${demoHistory.length})`}
                    </span>
                  </Button>
                )}
              </div>
            </div>

            {/* Progress bar when rendering */}
            {isRendering && (
              <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-primary h-full transition-all duration-300"
                  style={{ width: `${Math.max(5, latestDemo.progress)}%` }}
                />
              </div>
            )}

            {/* Error & Retry Box for Demo Render */}
            {latestDemo.status === "failed" ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                <div className="flex items-center gap-2">
                  <XCircle className="size-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      {isVi
                        ? "Render demo không thành công"
                        : "Demo render failed"}
                    </p>
                    {latestDemo.error && (
                      <p className="text-[11px] opacity-90">{latestDemo.error}</p>
                    )}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleStartRender}
                  disabled={isPending || Boolean(isRendering)}
                  className="h-7 text-xs border-destructive/40 text-destructive hover:bg-destructive/20 gap-1"
                >
                  <RefreshCw className="size-3" />
                  <span>{isVi ? "Thử lại render demo" : "Retry demo render"}</span>
                </Button>
              </div>
            ) : (
              latestDemo.error && (
                <p className="text-destructive text-[11px] bg-destructive/10 p-2 rounded border border-destructive/20">
                  {latestDemo.error}
                </p>
              )
            )}

            {/* Helpful link to watch older completed demo while current render is running/failed/cancelled */}
            {completedDemos.length > 0 && latestDemo.status !== "completed" && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/40 text-[11px] text-muted-foreground">
                <span>
                  {isVi
                    ? `Có bản demo v${completedDemos[0].version} đã hoàn thành trước đó.`
                    : `Previous completed demo v${completedDemos[0].version} is available.`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDemoId(completedDemos[0].id)
                    setActiveTab("rendered")
                  }}
                  className="font-medium text-primary hover:underline"
                >
                  {isVi ? "Xem video đã render →" : "View rendered output →"}
                </button>
              </div>
            )}

            {/* History Table */}
            {showHistory && (
              <div className="pt-2 border-t border-border/60 space-y-1.5">
                <p className="font-semibold text-xs text-muted-foreground">
                  {isVi ? "Các bản render demo trước đó:" : "Previous Demo Renders:"}
                </p>
                <div className="divide-y divide-border/40 rounded border border-border/60">
                  {demoHistory.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-medium">v{item.version}</span>
                        <span className="text-muted-foreground">
                          {formatBytes(item.sizeBytes)}
                        </span>
                        <span className="text-muted-foreground">•</span>
                        <span className="text-muted-foreground">
                          {item.createdAt.toLocaleTimeString(isVi ? "vi-VN" : "en-US", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {item.isStale && (
                          <span className="rounded bg-amber-500/10 px-1 text-[10px] text-amber-700 dark:text-amber-400">
                            {isVi ? "bản cũ" : "stale"}
                          </span>
                        )}
                      </div>

                      {item.status === "completed" ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDemoId(item.id)
                              setActiveTab("rendered")
                            }}
                            className={cn(
                              "inline-flex items-center gap-1 text-xs hover:underline",
                              activeCompletedDemo?.id === item.id
                                ? "font-bold text-primary"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            <Film className="size-3" />
                            <span>{isVi ? "Xem" : "View"}</span>
                          </button>
                          <a
                            href={`/api/studio/demos/${item.id}?download=1`}
                            download
                            className="inline-flex items-center gap-1 text-primary hover:underline text-xs"
                          >
                            <Download className="size-3" />
                            <span>{isVi ? "Tải" : "Download"}</span>
                          </a>
                        </div>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">
                          {item.status === "failed"
                            ? isVi ? "Thất bại" : "Failed"
                            : item.status === "cancelled"
                            ? isVi ? "Đã hủy" : "Cancelled"
                            : item.status}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
