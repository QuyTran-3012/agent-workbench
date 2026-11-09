import "server-only"

import { notFound, redirect } from "next/navigation"

import { canAccess } from "@/modules/access/can-access"
import { getEnabledModules } from "@/modules/access/user-modules"
import { type SessionUser } from "@/server/auth"
import { getSessionUser } from "@/server/session"

export async function getStudioUser(): Promise<SessionUser | null> {
  const user = await getSessionUser()
  if (!user) return null

  const modules = await getEnabledModules(user.id)
  if (!canAccess({ role: user.role, modules }, "youtube")) {
    return null
  }

  return user
}

export async function requireStudioUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) {
    redirect("/sign-in")
  }

  const modules = await getEnabledModules(user.id)
  if (!canAccess({ role: user.role, modules }, "youtube")) {
    notFound()
  }

  return user
}
