import "server-only"

import { notFound, redirect } from "next/navigation"
import { canAccess } from "@/modules/access/can-access"
import { getEnabledModules } from "@/modules/access/user-modules"
import { type SessionUser } from "@/server/auth"
import { getSessionUser } from "@/server/session"

export const AI_OFFICE_CLONE_MODULE_SLUG = "ai-office-clone"

export type AiOfficeCloneUser = SessionUser

export function canUserAccessAiOfficeClone(user: {
  role: string
  modules: readonly string[]
}): boolean {
  return canAccess(user, AI_OFFICE_CLONE_MODULE_SLUG)
}

export async function getAiOfficeCloneUser(): Promise<AiOfficeCloneUser | null> {
  const user = await getSessionUser()
  if (!user) return null

  const modules = await getEnabledModules(user.id)
  if (!canUserAccessAiOfficeClone({ role: user.role, modules })) {
    return null
  }

  return user
}

export async function requireAiOfficeCloneUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) {
    redirect("/sign-in")
  }

  const modules = await getEnabledModules(user.id)
  if (!canUserAccessAiOfficeClone({ role: user.role, modules })) {
    notFound()
  }

  return user
}
