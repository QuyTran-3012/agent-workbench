import Link from "next/link"
import { Plus } from "lucide-react"

import { StudioPageShell } from "@/components/studio/studio-page-shell"
import { VideoMasterDetail } from "@/components/studio/video-master-detail"
import { buttonVariants } from "@/components/ui/button"
import { getLocale } from "@/lib/get-locale"
import { cn } from "@/lib/utils"
import { requireStudioUser } from "@/modules/studio/access"
import { refreshVoicesIfStale, listVoices } from "@/modules/studio/philosophy/voices"
import { PhiloVideoDetail } from "@/components/studio/philosophy/philo-video-detail"
import { listMusicTracks } from "@/modules/studio/philosophy/music-tracks"
import { listStylePresets, listVisualMoods, listVisualPresets } from "@/modules/studio/philosophy/styles"
import { getPhiloDetailData } from "@/modules/studio/philosophy/player-data"
import { getVideoPlayerData } from "@/modules/studio/demo-actions"
import { listLibrary } from "@/modules/studio/library"
import { PIPELINES } from "@/modules/studio/pipelines"
import { listMuseAccounts } from "@/modules/studio/muse-accounts"
import { listTikTokAccounts } from "@/modules/studio/tiktok-accounts"
import { getVideoForUser, listVideos } from "@/modules/studio/videos"
import { prisma } from "@/server/db"

interface PageProps {
  searchParams: Promise<{ v?: string; pipeline?: string }>
}

export default async function StudioVideosPage({ searchParams }: PageProps) {
  const user = await requireStudioUser()
  const locale = await getLocale()
  const { v, pipeline } = await searchParams
  const enabledPipelines = PIPELINES.filter((p) => p.enabled)
  const filter = (enabledPipelines.find((p) => p.id === pipeline) ?? enabledPipelines[0]).id
  const videos = await listVideos(user.id, prisma, { pipeline: filter })

  // Cột phải: trình sửa cảnh Muse hoặc chi tiết video triết lý, tùy bộ lọc quy trình.
  const isPhilo = filter === "philosophy"
  const matchedRequested =
    typeof v === "string" && videos.some((item) => item.id === v) ? v : null
  const selectedId = matchedRequested ?? videos[0]?.id ?? null
  const voices = isPhilo ? (await refreshVoicesIfStale(), await listVoices(user.id)) : []
  const museAudio =
    selectedId && !isPhilo
      ? await prisma.studioVideo.findFirst({
          where: { id: selectedId, userId: user.id },
          select: {
            language: true,
            voiceId: true,
            voiceSpeed: true,
            musicAssetId: true,
            musicVolume: true,
            scenes: {
              select: { id: true, dialogue: true, audioAssetId: true, audioTextHash: true, audioCues: true, audioDurationMs: true },
              orderBy: { position: "asc" },
            },
          },
        })
      : null
  const museVoices = museAudio
    ? (await refreshVoicesIfStale(), await listVoices(user.id))
    : []
  const [styles, moods, presets] = isPhilo
    ? await Promise.all([listStylePresets(prisma), listVisualMoods(prisma), listVisualPresets(prisma)])
    : [[], [], []]
  const musicTracks = await listMusicTracks(prisma)
  const philoData = isPhilo && selectedId ? await getPhiloDetailData(prisma, user.id, selectedId) : null
  const tiktokAccounts = isPhilo ? await listTikTokAccounts(user.id) : []

  const [selectedVideo, characters, settings, museAccounts, playerData] = selectedId && !isPhilo
    ? await Promise.all([
        getVideoForUser(prisma, user.id, selectedId),
        listLibrary(user.id, "character"),
        listLibrary(user.id, "setting"),
        listMuseAccounts(user.id),
        getVideoPlayerData(selectedId),
      ])
    : [selectedId ? await getVideoForUser(prisma, user.id, selectedId) : null, [], [], [], null]

  const isVi = locale === "vi"

  return (
    <StudioPageShell
      locale={locale}
      headerAction={
        <Link
          href="/youtube/new"
          className={cn(buttonVariants({ variant: "default" }), "min-h-[40px]")}
        >
          <Plus className="mr-2 h-4 w-4" />
          {isVi ? "Tạo video mới" : "New video"}
        </Link>
      }
    >
      <nav
        aria-label={isVi ? "Lọc theo quy trình" : "Filter by pipeline"}
        className="mb-3 flex flex-wrap gap-2"
      >
        {enabledPipelines.map(({ id }) => (
            <Link
              key={id}
              href={`/youtube?pipeline=${id}`}
              aria-current={filter === id ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium",
                filter === id
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}
            >
              {id === "ai_muse" ? "AI Muse" : isVi ? "Triết lý" : "Philosophy"}
            </Link>
        ))}
      </nav>
      <VideoMasterDetail
        videos={videos}
        selectedVideo={selectedVideo}
        hasExplicitSelection={Boolean(matchedRequested)}
        characters={characters}
        settings={settings}
        museAccounts={museAccounts}
        playerData={playerData}
        detail={philoData ? <PhiloVideoDetail key={philoData.video.id} data={philoData} locale={locale} voices={voices} styles={styles} moods={moods} presets={presets} musicTracks={musicTracks} tiktokAccounts={tiktokAccounts} /> : undefined}
        locale={locale}
        voices={museVoices}
        voiceId={museAudio?.voiceId ?? null}
        voiceSpeed={museAudio?.voiceSpeed ?? 1}
        audioScenes={museAudio?.scenes ?? []}
        musicTracks={musicTracks}
        musicAssetId={museAudio?.musicAssetId ?? null}
        musicVolume={museAudio?.musicVolume ?? 0.22}
      />
    </StudioPageShell>
  )
}
