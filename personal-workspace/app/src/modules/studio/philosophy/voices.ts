import { z } from "zod"

import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"

import { fetchCitVoices } from "./cit-client"
import { fetchElevenLibrary } from "./elevenlabs-client"

export type Favorite = { voiceId: string; speed: number }
export type VoicePreference = {
  defaultVoiceId: string | null
  defaultSpeed: number
  favorites: Favorite[]
}
export type VoiceView = {
  id: string
  name: string
  gender: string
  language: string
  engine: string
  region: string | null
  description: string | null
}

export const FavoriteSchema = z.object({
  voiceId: z.string().min(1).max(200),
  speed: z.number().min(0.5).max(2),
})
export const PreferenceSchema = z.object({
  defaultVoiceId: z.string().min(1).max(200).nullable(),
  defaultSpeed: z.number().min(0.5).max(2),
  favorites: z.array(FavoriteSchema).max(50),
})

/** Upsert the CIT catalog; voices that disappeared from CIT are kept. */
export async function syncVoices(
  db: Pick<PrismaClient, "studioVoice" | "$transaction">,
  fetchImpl: typeof fetch = fetch,
  timeoutMs?: number
): Promise<{ count: number }> {
  const voices = await fetchCitVoices(fetchImpl, timeoutMs)
  const now = new Date()
  await db.$transaction(
    voices.map((v) => {
      const data = {
        name: v.name,
        language: v.language ?? "vi",
        gender: v.gender,
        region: v.region ?? null,
        description: v.description ?? null,
        isCloned: v.isCloned ?? false,
        featured: v.featured ?? false,
        syncedAt: now,
      }
      return db.studioVoice.upsert({
        where: { id: v.id },
        create: { id: v.id, engine: "vieneu", ...data },
        update: data,
      })
    })
  )
  return { count: voices.length }
}

export const ELEVEN_LANGUAGES = ["en", "vi"] as const
const ELEVEN_PER_GROUP = 50

/** Replaces the ElevenLabs catalog with the top 50 male + 50 female library voices per language. */
export async function syncElevenVoices(
  db: Pick<PrismaClient, "studioVoice" | "$transaction">,
  fetchImpl: typeof fetch = fetch
): Promise<{ count: number }> {
  const groups = ELEVEN_LANGUAGES.flatMap((language) =>
    (["male", "female"] as const).map((gender) => ({ language, gender }))
  )
  const fetched = await Promise.all(
    groups.map(async (g) => ({
      language: g.language,
      voices: await fetchElevenLibrary({ ...g, limit: ELEVEN_PER_GROUP }, fetchImpl),
    }))
  )
  const now = new Date()
  const rows = fetched.flatMap((f) => f.voices.map((v) => ({ ...v, language: f.language })))
  const unique = [...new Map(rows.map((r) => [r.id, r])).values()]
  await db.$transaction([
    db.studioVoice.deleteMany({ where: { engine: "elevenlabs", id: { notIn: unique.map((v) => v.id) } } }),
    ...unique.map((v) => {
      const data = {
        name: v.name,
        language: v.language,
        gender: v.gender,
        description: v.description,
        ownerId: v.ownerId,
        previewUrl: v.previewUrl,
        syncedAt: now,
      }
      return db.studioVoice.upsert({
        where: { id: v.id },
        create: { id: v.id, engine: "elevenlabs", ...data },
        update: data,
      })
    }),
  ])
  return { count: unique.length }
}

const STALE_MS = 10 * 60 * 1000

/** Best-effort auto sync when the catalog is empty or older than 10 minutes; CIT offline is ignored. */
export async function refreshVoicesIfStale(
  db: Pick<PrismaClient, "studioVoice" | "$transaction"> = prisma,
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  const newest = await db.studioVoice.findFirst({
    orderBy: { syncedAt: "desc" },
    select: { syncedAt: true },
  })
  if (newest && Date.now() - newest.syncedAt.getTime() < STALE_MS) return
  try {
    await syncVoices(db, fetchImpl, 3000)
  } catch {
    // shortcut: CIT unreachable keeps the cached catalog; the manual button still reports the error.
  }
}

export async function listVoices(): Promise<VoiceView[]> {
  return prisma.studioVoice.findMany({
    orderBy: [{ gender: "asc" }, { name: "asc" }],
    select: { id: true, name: true, gender: true, language: true, engine: true, region: true, description: true },
  })
}

export async function getVoicePreference(
  db: Pick<PrismaClient, "studioVoice" | "studioVoicePreference">,
  userId: string
): Promise<VoicePreference> {
  const row = await db.studioVoicePreference.findUnique({ where: { userId } })
  if (row) {
    const favorites = z.array(FavoriteSchema).safeParse(row.favorites)
    return {
      defaultVoiceId: row.defaultVoiceId,
      defaultSpeed: row.defaultSpeed,
      favorites: favorites.success ? favorites.data : [],
    }
  }
  const find = (name: string) =>
    db.studioVoice.findFirst({ where: { name }, select: { id: true } })
  const [minh, duyen] = await Promise.all([find("Thiện Minh"), find("Mỹ Duyên")])
  const favorites: Favorite[] = []
  if (minh) favorites.push({ voiceId: minh.id, speed: 1 })
  if (duyen) favorites.push({ voiceId: duyen.id, speed: 0.95 })
  return { defaultVoiceId: minh?.id ?? null, defaultSpeed: 1, favorites }
}
