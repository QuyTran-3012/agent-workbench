import "server-only"

import { notFound, redirect } from "next/navigation"
import { headers } from "next/headers"

import { canAccess } from "@/modules/access/can-access"
import { getEnabledModules } from "@/modules/access/user-modules"
import { type SessionUser } from "@/server/auth"
import { getSessionUser } from "@/server/session"
import { authenticateTaskToken, type TasksUser } from "./api-tokens"

export const TASKS_MODULE_SLUG = "tasks"

export function canUserAccessTasks(user: {
  role: string
  modules: readonly string[]
}): boolean {
  return canAccess(user, TASKS_MODULE_SLUG)
}

export async function getTasksUser(): Promise<TasksUser | null> {
  const authorization = (await headers()).get("authorization")
  // An invalid bearer must never fall back to a broader cookie session.
  if (authorization !== null) return authenticateTaskToken(authorization)
  const user = await getSessionUser()
  if (!user) return null

  const modules = await getEnabledModules(user.id)
  if (!canUserAccessTasks({ role: user.role, modules })) {
    return null
  }

  return user
}

export async function requireTasksUser(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) {
    redirect("/sign-in")
  }

  const modules = await getEnabledModules(user.id)
  if (!canUserAccessTasks({ role: user.role, modules })) {
    notFound()
  }

  return user
}
