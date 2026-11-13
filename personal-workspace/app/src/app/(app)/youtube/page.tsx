import Link from "next/link"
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
import { getVideoForUser, listVideos } from "@/modules/studio/videos"
import { prisma } from "@/server/db"

interface PageProps {
  searchParams: Promise<{ v?: string }>
}

export default async function StudioVideosPage({ searchParams }: PageProps) {
  const user = await requireStudioUser()
  const locale = await getLocale()
  const { v } = await searchParams
  const videos = await listVideos(user.id)

  const matchedRequested =
    typeof v === "string" && videos.some((item) => item.id === v) ? v : null
  const selectedId = matchedRequested ?? videos[0]?.id ?? null

  const [selectedVideo, characters, settings, museAccounts, playerData] = selectedId
    ? await Promise.all([
        getVideoForUser(prisma, user.id, selectedId),
        listLibrary(user.id, "character"),
        listLibrary(user.id, "setting"),
        listMuseAccounts(user.id),
        getVideoPlayerData(selectedId),
      ])
    : [null, [], [], [], null]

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
        selectedVideo={selectedVideo}
        hasExplicitSelection={Boolean(matchedRequested)}
        characters={characters}
        settings={settings}
        museAccounts={museAccounts}
        playerData={playerData}
        locale={locale}
      />
    </StudioPageShell>
  )
}
