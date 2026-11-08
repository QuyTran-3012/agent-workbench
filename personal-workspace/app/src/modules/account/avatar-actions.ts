"use server"

import { revalidatePath } from "next/cache"

import { isValidAvatar } from "@/modules/account/avatar"
import { prisma } from "@/server/db"
import { getSessionUser } from "@/server/session"

export async function setAvatar(
  image: string | null
): Promise<{ ok: true } | { ok: false; code: "FORBIDDEN" | "INVALID" }> {
  const user = await getSessionUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!isValidAvatar(image)) return { ok: false, code: "INVALID" }
  await prisma.user.update({ where: { id: user.id }, data: { image } })
  revalidatePath("/", "layout")
  return { ok: true }
}
