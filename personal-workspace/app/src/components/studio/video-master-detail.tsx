import type { ReactNode } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  Calendar,
  Film,
  LoaderCircle,
  Globe,
  Monitor,
  Palette,
  Plus,
  Smartphone,
  Sparkles,
  UserCheck,
} from "lucide-react"

import { DeleteVideoButton } from "@/components/studio/delete-video-button"
import { ListAutoRefresh } from "@/components/studio/list-auto-refresh"
import { JobStatus } from "@/components/studio/job-status"
import { MuseAudioToggles } from "@/components/studio/muse-audio-toggles"
import { MuseMusicPanel } from "@/components/studio/muse-music-panel"
import { SceneEditor } from "@/components/studio/scene-editor"
import { VideoPlayerCard } from "@/components/studio/video-player-card"
import { getStudioStatusConfig } from "@/components/studio/studio-status"
import { buttonVariants } from "@/components/ui/button"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { VideoPlayerData } from "@/modules/studio/demo-actions"
import type { LibraryItemView } from "@/modules/studio/library"
import type { MuseAccountView } from "@/modules/studio/muse-accounts"
import type { MusicTrackView } from "@/modules/studio/philosophy/music-tracks"
import type { VoiceView } from "@/modules/studio/philosophy/voices"
import type { VideoForUser, VideoListItem } from "@/modules/studio/videos"

interface VideoMasterDetailProps {
  videos: VideoListItem[]
  selectedVideo: VideoForUser | null
  hasExplicitSelection: boolean
  characters: LibraryItemView[]
  settings: LibraryItemView[]
  museAccounts: MuseAccountView[]
  playerData?: VideoPlayerData | null
  /** Chi tiết dựng sẵn (video triết lý) thay cho trình sửa cảnh Muse ở cột phải. */
  detail?: ReactNode
  locale: Locale
  voices?: VoiceView[]
  voiceId?: string | null
  voiceSpeed?: number | null
  audioScenes?: Array<{
    id: string
    dialogue: unknown
    audioAssetId: string | null
    audioTextHash: string | null
    audioCues?: unknown
    audioDurationMs?: number | null
  }>
  musicTracks?: MusicTrackView[]
  musicAssetId?: string | null
  musicVolume?: number | null
}

export function VideoMasterDetail({
  videos,
  selectedVideo,
  hasExplicitSelection,
  characters,
  settings,
  museAccounts,
  playerData,
  detail,
  locale,
  voices,
  voiceId,
  voiceSpeed,
  audioScenes,
  musicTracks,
  musicAssetId,
  musicVolume,
}: VideoMasterDetailProps) {
  const isVi = locale === "vi"

  if (videos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border p-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Film className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-base font-semibold">
          {isVi ? "Chưa có video nào" : "No videos yet"}
        </h3>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          {isVi
            ? "Bắt đầu sản xuất bằng cách tạo video đầu tiên từ ý tưởng của bạn với AI Muse."
            : "Get started by creating your first video from an idea using AI Muse."}
        </p>
        <div className="mt-6">
          <Link
            href="/youtube/new"
            className={cn(buttonVariants({ variant: "default" }))}
          >
            <Sparkles className="mr-2 h-4 w-4" />
            {isVi ? "Tạo video mới" : "Create new video"}
          </Link>
        </div>
      </div>
    )
  }

  const assignedAccount = selectedVideo
    ? museAccounts.find((a) => a.id === selectedVideo.museAccountId)
    : undefined
  const isRendering = Boolean(
    selectedVideo && videos.find((v) => v.id === selectedVideo.id)?.rendering
  )
  const isBusy = Boolean(
    selectedVideo &&
      (selectedVideo.activeJob !== null ||
        selectedVideo.ttsJob?.active === true ||
        selectedVideo.status === "generating_clips" ||
        isRendering)
  )
  const detailStatusConfig = selectedVideo
    ? getStudioStatusConfig(
        isRendering
          ? "rendering"
          : selectedVideo.status
      )
    : null
  const detailStatusLabel = detailStatusConfig
    ? detailStatusConfig.label[locale]
    : ""

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
      {/* Left Column (3/12): Compact Video List */}
      <ListAutoRefresh active={videos.some((v) => v.job) || selectedVideo?.ttsJob?.active === true} />
      <aside
        aria-label={isVi ? "Danh sách video" : "Video list"}
        className={cn(
          "lg:col-span-3 min-w-0",
          hasExplicitSelection && selectedVideo ? "hidden lg:block" : "block"
        )}
      >
        <div className="rounded-xl border border-border bg-card shadow-xs lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-9.5rem)] lg:flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Film className="size-4 shrink-0 text-primary" />
              <h2 className="truncate text-sm font-semibold">
                {isVi ? "Danh sách video" : "Videos"}
              </h2>
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {videos.length}
            </span>
          </div>

          <div className="space-y-1 overflow-y-auto p-1.5">
            {videos.map((video) => {
              const isSelected = selectedVideo?.id === video.id
              const status = getStudioStatusConfig(
                video.rendering ? "rendering" : video.status
              )
              const isPortrait = video.aspect === "9:16"

              return (
                <Link
                  key={video.id}
                  href={video.pipeline === "philosophy" ? `/youtube?pipeline=philosophy&v=${video.id}` : `/youtube?v=${video.id}`}
                  aria-current={isSelected ? "page" : undefined}
                  title={video.name}
                  className={cn(
                    "group flex min-h-[48px] flex-col gap-1.5 rounded-lg border border-transparent px-2.5 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:border-border/70 hover:bg-muted/50",
                    isSelected &&
                      (hasExplicitSelection
                        ? "border-primary/50 bg-primary/10 ring-1 ring-primary/20"
                        : "lg:border-primary/50 lg:bg-primary/10 lg:ring-1 lg:ring-primary/20")
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isPortrait ? (
                      <Smartphone
                        className={cn(
                          "size-3.5 shrink-0",
                          isSelected ? "text-primary" : "text-muted-foreground"
                        )}
                      />
                    ) : (
                      <Monitor
                        className={cn(
                          "size-3.5 shrink-0",
                          isSelected ? "text-primary" : "text-muted-foreground"
                        )}
                      />
                    )}
                    <span
                      className={cn(
                        "truncate font-mono text-xs font-semibold tracking-tight",
                        isSelected
                          ? "text-foreground"
                          : "text-foreground/90 group-hover:text-primary"
                      )}
                    >
                      {video.name}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pl-5.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight",
                        status.className
                      )}
                    >
                      <span
                        className={cn(
                          "size-1.5 shrink-0 rounded-full",
                          status.dotClassName
                        )}
                      />
                      <span className="truncate">
                        {status.compactLabel[locale]}
                      </span>
                    </span>

                    <span className="flex shrink-0 items-center gap-1">
                      <span className="rounded border border-border/70 bg-background/70 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {video.pipeline === "philosophy" ? "Video triết lý" : "Muse"}
                      </span>
                      <span className="rounded border border-border/70 bg-background/70 px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
                        {video.aspect}
                      </span>
                    </span>
                  </div>
                  {video.job && (
                    <p className="flex items-center gap-1.5 pl-5.5 text-[11px] text-primary">
                      <LoaderCircle className="size-3 animate-spin" />
                      {{ philo_tts: "Đang tạo giọng", philo_image: "Đang tạo ảnh", philo_script: "Đang viết kịch bản" }[video.job.type] ?? "Đang xử lý"}
                      {video.job.progress ? ` · ${video.job.progress}` : ""}
                    </p>
                  )}
                </Link>
              )
            })}
          </div>
        </div>
      </aside>

      {/* Right Column (9/12): Full Video Detail Displayed Inline */}
      <main
        className={cn(
          "lg:col-span-9 min-w-0 space-y-5",
          !hasExplicitSelection ? "hidden lg:block" : "block"
        )}
      >
        {detail ? (
          <>
            <div className="lg:hidden">
              <Link
                href="/youtube?pipeline=philosophy"
                className="inline-flex min-h-[44px] items-center text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                {isVi ? "Quay lại danh sách video" : "Back to videos"}
              </Link>
            </div>
            {detail}
          </>
        ) : selectedVideo && detailStatusConfig ? (
          <>
            {/* Mobile back link to compact list */}
            <div className="lg:hidden">
              <Link
                href="/youtube"
                className="inline-flex min-h-[44px] items-center text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                {isVi ? "Quay lại danh sách video" : "Back to videos"}
              </Link>
            </div>

            {/* Video Overview Header */}
            <section className="rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-xs space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-mono text-lg sm:text-xl font-bold tracking-tight text-foreground break-all">
                      {selectedVideo.name}
                    </h2>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                        detailStatusConfig.className
                      )}
                    >
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          detailStatusConfig.dotClassName
                        )}
                      />
                      {detailStatusLabel}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isVi ? "Tạo lúc: " : "Created: "}
                      {selectedVideo.createdAt.toLocaleString(
                        isVi ? "vi-VN" : "en-US"
                      )}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground font-medium">
                    <UserCheck className="h-3.5 w-3.5 text-primary" />
                    {assignedAccount
                      ? assignedAccount.name
                      : isVi
                        ? "Chưa chọn tài khoản Muse"
                        : "No Muse account"}
                  </span>

                  <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground font-medium">
                    {selectedVideo.aspect === "9:16" ? (
                      <Smartphone className="h-3.5 w-3.5 text-primary" />
                    ) : (
                      <Monitor className="h-3.5 w-3.5 text-primary" />
                    )}
                    {selectedVideo.aspect === "9:16"
                      ? isVi
                        ? "Dọc (9:16 Shorts)"
                        : "Vertical (9:16)"
                      : isVi
                        ? "Ngang (16:9 Standard)"
                        : "Horizontal (16:9)"}
                  </span>

                  <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground font-medium">
                    <Globe className="h-3.5 w-3.5 text-primary" />
                    {selectedVideo.language === "en"
                      ? isVi
                        ? "Tiếng Anh"
                        : "English"
                      : isVi
                        ? "Tiếng Việt"
                        : "Vietnamese"}
                  </span>

                  <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-muted-foreground font-medium">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    AI Muse
                  </span>

                  <DeleteVideoButton
                    key={`del-${selectedVideo.id}`}
                    videoId={selectedVideo.id}
                    videoName={selectedVideo.name}
                    locale={locale}
                    mode="detail"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-border/60">
                <div className="md:col-span-2 space-y-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    {isVi ? "Ý tưởng video" : "Video idea"}
                  </span>
                  <p className="text-sm text-foreground/95 leading-relaxed whitespace-pre-wrap">
                    {selectedVideo.idea}
                  </p>
                </div>

                {selectedVideo.style && (
                  <div className="space-y-1">
                    <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                      <Palette className="h-3.5 w-3.5 text-muted-foreground" />
                      {isVi ? "Phong cách nghệ thuật" : "Art style"}
                    </span>
                    <p className="text-sm text-foreground/95 leading-relaxed">
                      {selectedVideo.style}
                    </p>
                  </div>
                )}
              </div>
            </section>

            <JobStatus
              key={`job-${selectedVideo.id}`}
              videoId={selectedVideo.id}
              videoStatus={selectedVideo.status}
              latestJob={selectedVideo.latestJob}
              locale={locale}
            />

            {selectedVideo.pipeline === "ai_muse" && (
              <MuseAudioToggles
                key={`audio-toggles-${selectedVideo.id}-${selectedVideo.updatedAt.getTime()}`}
                videoId={selectedVideo.id}
                noVoice={selectedVideo.museNoVoice}
                subtitles={selectedVideo.museSubtitles}
                voiceMerge={selectedVideo.museVoiceMerge}
                disabled={isBusy}
                locale={locale}
                voices={voices}
                language={selectedVideo.language}
                voiceId={voiceId}
                voiceSpeed={voiceSpeed}
                scenes={audioScenes}
                ttsJob={selectedVideo.ttsJob}
              />
            )}

            {selectedVideo.pipeline === "ai_muse" && (
              <MuseMusicPanel
                key={`music-panel-${selectedVideo.id}-${selectedVideo.updatedAt.getTime()}`}
                videoId={selectedVideo.id}
                musicAssetId={musicAssetId}
                musicVolume={musicVolume}
                musicTracks={musicTracks}
                disabled={isBusy}
              />
            )}

            {playerData && (
              <VideoPlayerCard
                key={`player-${selectedVideo.id}-${playerData.eligibility.ok ? playerData.eligibility.snapshotHash : "not-ready"}`}
                videoId={selectedVideo.id}
                videoName={selectedVideo.name}
                playerData={playerData}
                locale={locale}
              />
            )}

            <SceneEditor
              key={`${selectedVideo.id}-${selectedVideo.updatedAt.getTime()}`}
              video={selectedVideo}
              characters={characters}
              settings={settings}
              accounts={museAccounts}
              locale={locale}
              audioScenes={audioScenes}
            />
          </>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            <p>
              {isVi
                ? "Chọn một video ở danh sách bên trái để xem chi tiết."
                : "Select a video from the list to view its details."}
            </p>
            <Link
              href="/youtube/new"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4")}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              {isVi ? "Tạo video mới" : "New video"}
            </Link>
          </div>
        )}
      </main>
    </div>
  )
}
