import { navItems } from "@/lib/nav"

export const ALWAYS_ON: readonly string[] = ["", "settings"]
export const ADMIN_ROUTE = "user-management"
export const ADMIN_ROUTES: readonly string[] = [
  ADMIN_ROUTE,
  "knowledge-graph",
  "ai-office",
  "operations",
]
export const TOGGLEABLE: readonly string[] = navItems
  .map((item) => item.slug)
  .filter((slug) => !ALWAYS_ON.includes(slug) && !ADMIN_ROUTES.includes(slug))

export function isToggleable(slug: string): boolean {
  return TOGGLEABLE.includes(slug)
}
