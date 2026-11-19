import { z } from "zod"

import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"

import { fetchCitVoices } from "./cit-client"
import { ELEVEN_COLLECTION_TITLE, fetchElevenCollection, fetchElevenLibraryVoice } from "./elevenlabs-client"

export type Favorite = { voiceId: string; speed: number }
export type VoicePreference = {
  defaultVoiceId: string | null
  defaultSpeed: number
  favorites: Favorite[]
  enabledVoiceIds?: string[]
  enabledVoiceEngines?: string[]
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
const ELEVEN_PER_GROUP = 100

/** Syncs up to 100 voices per language/gender from the user's Youtube collection. */
export async function syncElevenVoices(
  db: Pick<PrismaClient, "studioVoice" | "studioVoicePreference" | "$transaction">,
  fetchImpl: typeof fetch = fetch
): Promise<{ count: number }> {
  const collectionVoices = await fetchElevenCollection({ title: ELEVEN_COLLECTION_TITLE, limit: ELEVEN_LANGUAGES.length * 2 * ELEVEN_PER_GROUP }, fetchImpl)
  const fetched = ELEVEN_LANGUAGES.flatMap((language) =>
    (["male", "female"] as const).map((gender) => ({
      language,
      voices: collectionVoices.filter((voice) => voice.language === language && voice.gender === gender).slice(0, ELEVEN_PER_GROUP),
    }))
  )
  const now = new Date()
  const rows = fetched.flatMap((f) => f.voices.map((v) => ({ ...v, language: f.language })))
  const unique = [...new Map(rows.map((r) => [r.id, r])).values()]
  const retainedIds = unique.map((v) => v.id)
  // Only drop references to ElevenLabs voices this sync deletes; VieNeu (CIT) IDs must survive.
  const removedIds = new Set(
    (await db.studioVoice.findMany({ where: { engine: "elevenlabs", id: { notIn: retainedIds } }, select: { id: true } })).map((v) => v.id)
  )
  const keep = (id: string) => !removedIds.has(id)
  const preferences = await db.studioVoicePreference.findMany({
    select: { userId: true, defaultVoiceId: true, favorites: true, enabledVoiceIds: true },
  })
  await db.$transaction([
    db.studioVoice.deleteMany({ where: { engine: "elevenlabs", id: { notIn: retainedIds } } }),
    ...preferences.map((preference) => {
      const parsed = z.array(FavoriteSchema).safeParse(preference.favorites)
      const favorites = parsed.success ? parsed.data.filter((favorite) => keep(favorite.voiceId)) : []
      return db.studioVoicePreference.update({
        where: { userId: preference.userId },
        data: {
          favorites,
          enabledVoiceIds: preference.enabledVoiceIds.filter(keep),
          defaultVoiceId: preference.defaultVoiceId && keep(preference.defaultVoiceId) ? preference.defaultVoiceId : null,
        },
      })
    }),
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

/** Imports one shared voice and enables/favorites it for the requesting user. */
export async function importElevenVoice(
  db: Pick<PrismaClient, "studioVoice" | "studioVoicePreference" | "$transaction">,
  userId: string,
  voiceId: string,
  fetchImpl: typeof fetch = fetch
): Promise<VoiceView> {
  const voice = await fetchElevenLibraryVoice(voiceId, fetchImpl)
  const now = new Date()
  await db.$transaction(async (tx) => {
    await tx.studioVoice.upsert({
      where: { id: voice.id },
      create: {
        id: voice.id,
        engine: "elevenlabs",
        name: voice.name,
        language: voice.language,
        gender: voice.gender,
        description: voice.description,
        ownerId: voice.ownerId,
        previewUrl: voice.previewUrl,
        syncedAt: now,
      },
      update: {
        name: voice.name,
        language: voice.language,
        gender: voice.gender,
        description: voice.description,
        ownerId: voice.ownerId,
        previewUrl: voice.previewUrl,
        syncedAt: now,
      },
    })
    const existing = await tx.studioVoicePreference.findUnique({ where: { userId } })
    const initial = existing ?? await getVoicePreference(db, userId)
    const favorites = z.array(FavoriteSchema).safeParse(initial.favorites).success
      ? z.array(FavoriteSchema).parse(initial.favorites)
      : []
    if (!favorites.some((favorite) => favorite.voiceId === voice.id)) favorites.push({ voiceId: voice.id, speed: initial.defaultSpeed })
    const enabledVoiceIds = [...new Set([...(initial.enabledVoiceIds ?? []), voice.id])]
    await tx.studioVoicePreference.upsert({
      where: { userId },
      create: {
        userId,
        defaultVoiceId: initial.defaultVoiceId,
        defaultSpeed: initial.defaultSpeed,
        favorites,
        enabledVoiceIds,
        enabledVoiceEngines: initial.enabledVoiceEngines ?? ["vieneu", "elevenlabs"],
      },
      update: { favorites, enabledVoiceIds },
    })
  })
  return {
    id: voice.id,
    name: voice.name,
    gender: voice.gender,
    language: voice.language,
    engine: "elevenlabs",
    region: null,
    description: voice.description,
  }
}

const STALE_MS = 10 * 60 * 1000
let lastFailedSyncAt = 0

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
  // A failed sync leaves syncedAt old; without this every page render (and every poll) waits on CIT again.
  if (newest && Date.now() - lastFailedSyncAt < STALE_MS) return
  try {
    await syncVoices(db, fetchImpl, 3000)
  } catch {
    lastFailedSyncAt = Date.now()
    // shortcut: CIT unreachable keeps the cached catalog; the manual button still reports the error.
  }
}

export async function listVoices(userId?: string, db: Pick<PrismaClient, "studioVoice" | "studioVoicePreference"> = prisma): Promise<VoiceView[]> {
  const preference = userId ? await db.studioVoicePreference.findUnique({ where: { userId }, select: { enabledVoiceIds: true, enabledVoiceEngines: true } }) : null
  return db.studioVoice.findMany({
    ...(userId ? { where: { id: { in: preference?.enabledVoiceIds ?? [] }, engine: { in: preference?.enabledVoiceEngines ?? [] } } } : {}),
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
      enabledVoiceIds: row.enabledVoiceIds,
      enabledVoiceEngines: row.enabledVoiceEngines,
    }
  }
  const find = (name: string) =>
    db.studioVoice.findFirst({ where: { name }, select: { id: true } })
  const [minh, duyen] = await Promise.all([find("Thiện Minh"), find("Mỹ Duyên")])
  const favorites: Favorite[] = []
  if (minh) favorites.push({ voiceId: minh.id, speed: 1 })
  if (duyen) favorites.push({ voiceId: duyen.id, speed: 0.95 })
  return { defaultVoiceId: minh?.id ?? null, defaultSpeed: 1, favorites, enabledVoiceIds: [], enabledVoiceEngines: ["vieneu", "elevenlabs"] }
}

export async function setVoiceEngineEnabled(db: PrismaClient, userId: string, engine: "vieneu" | "elevenlabs", enabled: boolean): Promise<void> {
  const initial = await getVoicePreference(db, userId)
  await db.$transaction(async (tx) => {
    const pref = await tx.studioVoicePreference.upsert({
      where: { userId }, create: { userId, defaultVoiceId: initial.defaultVoiceId, defaultSpeed: initial.defaultSpeed, favorites: initial.favorites }, update: { userId },
    })
    const engines = new Set(pref.enabledVoiceEngines)
    if (enabled) engines.add(engine)
    else engines.delete(engine)
    await tx.studioVoicePreference.update({ where: { userId }, data: { enabledVoiceEngines: [...engines] } })
  })
}

/** Catalog visibility belongs to each user. Updating one toggle must preserve the other settings. */
export async function setVoiceEnabled(db: PrismaClient, userId: string, voiceId: string, enabled: boolean): Promise<boolean> {
  const initial = await getVoicePreference(db, userId)
  return db.$transaction(async (tx) => {
    const voice = await tx.studioVoice.findUnique({ where: { id: voiceId }, select: { engine: true } })
    if (!voice || !["vieneu", "elevenlabs"].includes(voice.engine)) return false
    // The upsert updates the same row, holding its write lock until this transaction commits.
    const pref = await tx.studioVoicePreference.upsert({
      where: { userId }, create: { userId, defaultVoiceId: initial.defaultVoiceId, defaultSpeed: initial.defaultSpeed, favorites: initial.favorites }, update: { userId },
    })
    const ids = new Set(pref.enabledVoiceIds)
    if (enabled) ids.add(voiceId)
    else ids.delete(voiceId)
    await tx.studioVoicePreference.update({
      where: { userId },
      data: { enabledVoiceIds: [...ids], ...(!enabled && pref.defaultVoiceId === voiceId ? { defaultVoiceId: null } : {}) },
    })
    return true
  })
}
