import type { PrismaClient } from "@/generated/prisma/client"

export type MusicTrackView = { id: string; name: string; size: number; situation: string | null }

export async function listMusicTracks(db: PrismaClient): Promise<MusicTrackView[]> {
  return db.studioMusicTrack.findMany({
    select: { id: true, name: true, size: true, situation: true },
    orderBy: [{ situation: "asc" }, { slug: "asc" }],
  })
}
