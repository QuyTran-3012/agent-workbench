import { ADMIN_ROUTES, ALWAYS_ON, TOGGLEABLE } from "@/modules/access/modules"

type AccessUser = { role: string; modules: readonly string[] }

export function canAccess(user: AccessUser, slug: string): boolean {
  if (user.role !== "admin" && user.role !== "user") return false
  if (ADMIN_ROUTES.includes(slug)) return user.role === "admin"
  if (ALWAYS_ON.includes(slug)) return true
  if (!TOGGLEABLE.includes(slug)) return false
  return user.role === "admin" || user.modules.includes(slug)
}
