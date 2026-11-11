import "server-only"

import { notFound, redirect } from "next/navigation"

import type { PrismaClient } from "@/generated/prisma/client"
import { canAccess } from "@/modules/access/can-access"
import { isAdmin } from "@/modules/access/is-admin"
import { isToggleable } from "@/modules/access/modules"
import { getEnabledModules } from "@/modules/access/user-modules"
import type { SessionUser } from "@/server/auth"
import { getSessionUser } from "@/server/session"

export const PROMPTS_MODULE_SLUG = "resources" as const

export type PromptsAccessUserInput = {
  role: string
  banned?: boolean | null
  modules: readonly string[]
}

export type PromptsAccessViewer = SessionUser & {
  modules: string[]
  isAdmin: boolean
}

export type PromptsAccessResult =
  | { ok: true; viewer: PromptsAccessViewer }
  | { ok: false; code: "UNAUTHENTICATED" | "FORBIDDEN" }

export type PromptsActorAccessResult =
  { ok: true; viewer: PromptsAccessViewer } | { ok: false; code: "FORBIDDEN" }

function buildPromptsViewer(
  user: SessionUser,
  modules: string[]
): PromptsAccessViewer {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    banned: Boolean(user.banned),
    image: user.image,
    modules,
    isAdmin: isAdmin(user),
  }
}

/**
 * Pure check for whether a user may read the shared prompts catalog.
 */
export function canAccessPromptsCatalog(
  user: PromptsAccessUserInput | null
): boolean {
  if (!user || Boolean(user.banned)) return false
  return canAccess(
    { role: user.role, modules: user.modules },
    PROMPTS_MODULE_SLUG
  )
}

/**
 * Pure check for whether a user may perform prompts admin/crawl actions.
 */
export function canManagePrompts(
  user: { role: string; banned?: boolean | null } | null
): boolean {
  if (!user || Boolean(user.banned)) return false
  return user.role === "admin"
}

/**
 * Pure check for reading or mutating a user's personal prompt notes/favorites.
 * Even admins cannot access another user's personal state.
 */
export function canAccessPersonalPromptState(
  user: (PromptsAccessUserInput & { id: string }) | null,
  ownerUserId: string
): boolean {
  if (!user || ownerUserId.trim().length === 0) return false
  if (user.id !== ownerUserId) return false
  return canAccessPromptsCatalog(user)
}

/**
 * Resolves a fresh prompts viewer from the database by user ID, failing closed
 * when banned, lacking a valid role, or missing catalog access.
 */
export async function resolvePromptsViewerByUserId(
  db: PrismaClient,
  userId: string
): Promise<PromptsAccessViewer | null> {
  if (!userId) return null

  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      banned: true,
      image: true,
      modules: { select: { module: true } },
    },
  })

  if (!user || user.banned || (user.role !== "admin" && user.role !== "user")) {
    return null
  }

  // Strip non-toggleable slugs at read time in case raw DB rows were injected.
  const modules = user.modules.map((m) => m.module).filter(isToggleable)
  if (
    !canAccessPromptsCatalog({
      role: user.role,
      banned: user.banned,
      modules,
    })
  ) {
    return null
  }

  return buildPromptsViewer(
    {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      banned: Boolean(user.banned),
      image: user.image,
    },
    modules
  )
}

/**
 * Authorizes the current session user for reading the prompts catalog.
 */
export async function authorizePromptsRead(): Promise<PromptsAccessResult> {
  const user = await getSessionUser()
  if (!user) {
    return { ok: false, code: "UNAUTHENTICATED" }
  }

  const modules = await getEnabledModules(user.id)
  if (
    !canAccessPromptsCatalog({
      role: user.role,
      banned: user.banned,
      modules,
    })
  ) {
    return { ok: false, code: "FORBIDDEN" }
  }

  return { ok: true, viewer: buildPromptsViewer(user, modules) }
}

/**
 * Authorizes the current session user for prompts admin operations.
 */
export async function authorizePromptsAdmin(): Promise<PromptsAccessResult> {
  const user = await getSessionUser()
  if (!user) {
    return { ok: false, code: "UNAUTHENTICATED" }
  }
  if (!canManagePrompts(user)) {
    return { ok: false, code: "FORBIDDEN" }
  }

  const modules = await getEnabledModules(user.id)
  return { ok: true, viewer: buildPromptsViewer(user, modules) }
}

async function resolveOptionalViewer(
  authorize: () => Promise<PromptsAccessResult>
): Promise<PromptsAccessViewer | null> {
  const result = await authorize()
  return result.ok ? result.viewer : null
}

async function requirePageViewer(
  authorize: () => Promise<PromptsAccessResult>
): Promise<PromptsAccessViewer> {
  const result = await authorize()
  if (!result.ok) {
    if (result.code === "UNAUTHENTICATED") {
      redirect("/sign-in")
    } else {
      notFound()
    }
  }
  return result.viewer
}

/**
 * Returns the authenticated prompts reader viewer, or null when unauthorized.
 */
export function getPromptsReader(): Promise<PromptsAccessViewer | null> {
  return resolveOptionalViewer(authorizePromptsRead)
}

/**
 * Returns the authenticated prompts admin viewer, or null when unauthorized.
 */
export function getPromptsAdmin(): Promise<PromptsAccessViewer | null> {
  return resolveOptionalViewer(authorizePromptsAdmin)
}

/**
 * Server Component page guard requiring prompts catalog read access.
 */
export function requirePromptsReaderPage(): Promise<PromptsAccessViewer> {
  return requirePageViewer(authorizePromptsRead)
}

/**
 * Server Component page guard requiring prompts admin access.
 */
export function requirePromptsAdminPage(): Promise<PromptsAccessViewer> {
  return requirePageViewer(authorizePromptsAdmin)
}

/**
 * Authorizes an already-resolved viewer for catalog read operations.
 */
export function authorizeViewerForCatalogRead(
  viewer: PromptsAccessViewer | null
): PromptsActorAccessResult {
  if (!viewer || !canAccessPromptsCatalog(viewer)) {
    return { ok: false, code: "FORBIDDEN" }
  }
  return { ok: true, viewer }
}

/**
 * Authorizes an already-resolved viewer for prompts admin actions.
 */
export function authorizeViewerForAdminAction(
  viewer: PromptsAccessViewer | null
): PromptsActorAccessResult {
  if (!viewer || !canManagePrompts(viewer)) {
    return { ok: false, code: "FORBIDDEN" }
  }
  return { ok: true, viewer }
}

/**
 * Authorizes access to a specific user's personal prompt state (notes/favorites).
 */
export function authorizePersonalPromptStateAccess(
  viewer: PromptsAccessViewer | null,
  ownerUserId: string
): { ok: true; userId: string } | { ok: false; code: "FORBIDDEN" } {
  if (!viewer || !canAccessPersonalPromptState(viewer, ownerUserId)) {
    return { ok: false, code: "FORBIDDEN" }
  }
  return { ok: true, userId: viewer.id }
}
