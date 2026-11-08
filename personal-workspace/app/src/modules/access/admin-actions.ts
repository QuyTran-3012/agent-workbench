"use server"

import { revalidatePath } from "next/cache"
import { headers } from "next/headers"

import { isAdmin } from "@/modules/access/is-admin"
import { isToggleable } from "@/modules/access/modules"
import { setModule } from "@/modules/access/user-modules"
import { auth } from "@/server/auth"
import { prisma } from "@/server/db"
import { getSessionUser } from "@/server/session"

export type ActionResult =
  | { ok: true }
  | {
      ok: false
      code: "FORBIDDEN" | "INVALID_MODULE" | "ADMIN_PROTECTED" | "ERROR"
    }

async function targetError(userId: string): Promise<ActionResult | null> {
  if (typeof userId !== "string" || !userId.trim() || userId.length > 256) {
    return { ok: false, code: "ERROR" }
  }
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  })
  if (!target) return { ok: false, code: "ERROR" }
  if (target.role === "admin") return { ok: false, code: "ADMIN_PROTECTED" }
  return null
}

function failure(error: unknown): ActionResult {
  let code: unknown = error instanceof Error ? error.message : undefined
  if (error && typeof error === "object" && "body" in error) {
    const body = error.body
    if (body && typeof body === "object" && "code" in body) code = body.code
  }
  if (
    code === "INVALID_MODULE" ||
    code === "ADMIN_PROTECTED" ||
    code === "FORBIDDEN"
  ) {
    return { ok: false, code }
  }
  if (code === "ROLE_CHANGE_FORBIDDEN") return { ok: false, code: "FORBIDDEN" }
  return { ok: false, code: "ERROR" }
}

export async function toggleModule(
  userId: string,
  slug: string,
  enabled: boolean
): Promise<ActionResult> {
  try {
    if (!isAdmin(await getSessionUser()))
      return { ok: false, code: "FORBIDDEN" }
    if (typeof slug !== "string" || !isToggleable(slug)) {
      return { ok: false, code: "INVALID_MODULE" }
    }
    if (typeof enabled !== "boolean") return { ok: false, code: "ERROR" }
    const invalidTarget = await targetError(userId)
    if (invalidTarget) return invalidTarget
    await setModule(userId, slug, enabled)
    revalidatePath("/user-management")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}

export async function banUser(userId: string): Promise<ActionResult> {
  try {
    if (!isAdmin(await getSessionUser()))
      return { ok: false, code: "FORBIDDEN" }
    const invalidTarget = await targetError(userId)
    if (invalidTarget) return invalidTarget
    await auth.api.banUser({ headers: await headers(), body: { userId } })
    revalidatePath("/user-management")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}

export async function unbanUser(userId: string): Promise<ActionResult> {
  try {
    if (!isAdmin(await getSessionUser()))
      return { ok: false, code: "FORBIDDEN" }
    const invalidTarget = await targetError(userId)
    if (invalidTarget) return invalidTarget
    await auth.api.unbanUser({ headers: await headers(), body: { userId } })
    revalidatePath("/user-management")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}

export async function setUserPassword(
  userId: string,
  newPassword: string
): Promise<ActionResult> {
  try {
    if (!isAdmin(await getSessionUser()))
      return { ok: false, code: "FORBIDDEN" }
    if (
      typeof newPassword !== "string" ||
      newPassword.length < 8 ||
      newPassword.length > 128
    ) {
      return { ok: false, code: "ERROR" }
    }
    const invalidTarget = await targetError(userId)
    if (invalidTarget) return invalidTarget
    await auth.api.setUserPassword({
      headers: await headers(),
      body: { userId, newPassword },
    })
    revalidatePath("/user-management")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}
