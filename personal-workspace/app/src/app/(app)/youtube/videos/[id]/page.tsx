import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { Plus } from "lucide-react"

import { StudioPageShell } from "@/components/studio/studio-page-shell"
import { VideoMasterDetail } from "@/components/studio/video-master-detail"
import { buttonVariants } from "@/components/ui/button"
import { getLocale } from "@/lib/get-locale"
import { cn } from "@/lib/utils"
import { requireStudioUser } from "@/modules/studio/access"
import { getVideoPlayerData } from "@/modules/studio/demo-actions"
import { listLibrary } from "@/modules/studio/library"
import { listMuseAccounts } from "@/modules/studio/muse-accounts"
import { listMusicTracks } from "@/modules/studio/philosophy/music-tracks"
import { listVoices } from "@/modules/studio/philosophy/voices"
import { getVideoForUser, listVideos } from "@/modules/studio/videos"
import { prisma } from "@/server/db"

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function StudioVideoDetailPage({ params }: PageProps) {
  const { id } = await params
  const user = await requireStudioUser()
  const locale = await getLocale()

  const [videos, video] = await Promise.all([
    listVideos(user.id),
    getVideoForUser(prisma, user.id, id),
  ])

  if (!video) {
    notFound()
  }

  if (video.pipeline === "philosophy") redirect(`/youtube?pipeline=philosophy&v=${id}`)

  const [characters, settings, museAccounts, playerData, allVoices, videoAudio, musicTracks] = await Promise.all([
    listLibrary(user.id, "character"),
    listLibrary(user.id, "setting"),
    listMuseAccounts(user.id),
    getVideoPlayerData(id),
    listVoices(user.id),
    prisma.studioVideo.findUnique({
      where: { id },
      select: {
        voiceId: true,
        voiceSpeed: true,
        musicAssetId: true,
        musicVolume: true,
        scenes: {
          select: {
            id: true,
            dialogue: true,
            audioAssetId: true,
            audioTextHash: true,
            audioCues: true,
            audioDurationMs: true,
          },
          orderBy: { position: "asc" },
        },
      },
    }),
    listMusicTracks(prisma),
  ])

  const voices = allVoices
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
      <VideoMasterDetail
        videos={videos}
        selectedVideo={video}
        hasExplicitSelection={true}
        characters={characters}
        settings={settings}
        museAccounts={museAccounts}
        playerData={playerData}
        locale={locale}
        voices={voices}
        voiceId={videoAudio?.voiceId ?? null}
        voiceSpeed={videoAudio?.voiceSpeed ?? 1}
        audioScenes={videoAudio?.scenes ?? []}
        musicTracks={musicTracks}
        musicAssetId={videoAudio?.musicAssetId ?? null}
        musicVolume={videoAudio?.musicVolume ?? 0.22}
      />
    </StudioPageShell>
  )
}
