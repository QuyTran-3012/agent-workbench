import type { SessionUser } from "@/server/auth"

export function isAdmin(user: SessionUser | null): boolean {
  return user?.role === "admin" && !user.banned
}
