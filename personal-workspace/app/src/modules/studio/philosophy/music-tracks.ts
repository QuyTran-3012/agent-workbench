import type { PrismaClient } from "@/generated/prisma/client"

export type MusicTrackView = { id: string; name: string; size: number }

export async function listMusicTracks(db: PrismaClient): Promise<MusicTrackView[]> {
  return db.studioMusicTrack.findMany({ select: { id: true, name: true, size: true }, orderBy: { slug: "asc" } })
}
