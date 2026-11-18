"use server"

import { revalidatePath } from "next/cache"

import { isAdmin } from "@/modules/access/is-admin"
import { getStudioUser } from "@/modules/studio/access"
import { prisma } from "@/server/db"
import { getSessionUser } from "@/server/session"

import { ElevenError } from "./elevenlabs-client"
import { importElevenVoice, PreferenceSchema, setVoiceEnabled, setVoiceEngineEnabled, syncElevenVoices, syncVoices, type VoicePreference } from "./voices"

export type VoiceActionResult = { ok: true } | { ok: false; code: "FORBIDDEN" | "INVALID" | "CIT" | "ELEVEN" }

export async function setVoiceEngineEnabledAction(engine: "vieneu" | "elevenlabs", enabled: boolean): Promise<VoiceActionResult> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!["vieneu", "elevenlabs"].includes(engine) || typeof enabled !== "boolean") return { ok: false, code: "INVALID" }
  await setVoiceEngineEnabled(prisma, user.id, engine, enabled)
  revalidatePath("/youtube/settings")
  revalidatePath("/youtube")
  revalidatePath("/youtube/new")
  revalidatePath("/youtube/videos/[id]", "page")
  return { ok: true }
}

export async function setVoiceEnabledAction(voiceId: string, enabled: boolean): Promise<VoiceActionResult> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (typeof voiceId !== "string" || !voiceId || voiceId.length > 200 || typeof enabled !== "boolean") return { ok: false, code: "INVALID" }
  if (!(await setVoiceEnabled(prisma, user.id, voiceId, enabled))) return { ok: false, code: "INVALID" }
  revalidatePath("/youtube/settings")
  revalidatePath("/youtube")
  revalidatePath("/youtube/new")
  revalidatePath("/youtube/videos/[id]", "page")
  return { ok: true }
}

export async function saveVoicePreferenceAction(input: VoicePreference): Promise<VoiceActionResult> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  const parsed = PreferenceSchema.safeParse(input)
  if (!parsed.success) return { ok: false, code: "INVALID" }
  const data = parsed.data
  await prisma.studioVoicePreference.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...data },
    update: data,
  })
  revalidatePath("/youtube/settings")
  return { ok: true }
}

export async function syncVoicesAction(): Promise<
  VoiceActionResult | { ok: true; count: number }
> {
  const user = await getSessionUser()
  if (!user || !isAdmin(user)) return { ok: false, code: "FORBIDDEN" }
  try {
    const { count } = await syncVoices(prisma)
    revalidatePath("/youtube/settings")
    return { ok: true, count }
  } catch {
    return { ok: false, code: "CIT" }
  }
}

export async function syncElevenVoicesAction(): Promise<VoiceActionResult | { ok: true; count: number }> {
  const user = await getSessionUser()
  if (!isAdmin(user)) return { ok: false, code: "FORBIDDEN" }
  try {
    const { count } = await syncElevenVoices(prisma)
    revalidatePath("/youtube/settings")
    return { ok: true, count }
  } catch {
    return { ok: false, code: "CIT" }
  }
}

export async function importElevenVoiceAction(voiceId: string): Promise<VoiceActionResult | { ok: true; voice: Awaited<ReturnType<typeof importElevenVoice>> }> {
  const user = await getSessionUser()
  if (!user || !isAdmin(user)) return { ok: false, code: "FORBIDDEN" }
  const id = typeof voiceId === "string" ? voiceId.trim() : ""
  if (!id || id.length > 200) return { ok: false, code: "INVALID" }
  try {
    const voice = await importElevenVoice(prisma, user.id, id)
    revalidatePath("/youtube/settings")
    revalidatePath("/youtube")
    revalidatePath("/youtube/new")
    return { ok: true, voice }
  } catch (error) {
    if (error instanceof ElevenError) return { ok: false, code: "ELEVEN" }
    return { ok: false, code: "ELEVEN" }
  }
}
