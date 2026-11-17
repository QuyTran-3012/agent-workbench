"use server"

import { revalidatePath } from "next/cache"

import { isAdmin } from "@/modules/access/is-admin"
import { getStudioUser } from "@/modules/studio/access"
import { prisma } from "@/server/db"
import { getSessionUser } from "@/server/session"

import { PreferenceSchema, syncElevenVoices, syncVoices, type VoicePreference } from "./voices"

export type VoiceActionResult = { ok: true } | { ok: false; code: "FORBIDDEN" | "INVALID" | "CIT" }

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
  if (!isAdmin(user)) return { ok: false, code: "FORBIDDEN" }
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
