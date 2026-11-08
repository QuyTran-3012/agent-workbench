export type AdminGuardCode = "OK" | "ROLE_CHANGE_FORBIDDEN" | "ADMIN_PROTECTED"

type GuardBody = { role?: unknown; userId?: unknown; data?: unknown }

const protectedActions = new Set([
  "/admin/ban-user",
  "/admin/unban-user",
  "/admin/remove-user",
  "/admin/set-user-password",
  "/admin/impersonate-user",
  "/admin/revoke-user-session",
  "/admin/revoke-user-sessions",
  "/admin/update-user",
])

const allowedAdminPaths = new Set([
  ...protectedActions,
  "/admin/create-user",
  "/admin/list-users",
  "/admin/get-user",
  "/admin/list-user-sessions",
  "/admin/stop-impersonating",
  "/admin/has-permission",
])

export function guardAdminEndpoint(
  path: string,
  body: GuardBody,
  targetRole: string | null
): AdminGuardCode {
  if (!path.startsWith("/admin/")) return "OK"
  if (path === "/admin/set-role" || !allowedAdminPaths.has(path)) {
    return "ROLE_CHANGE_FORBIDDEN"
  }
  if (path === "/admin/create-user" || path === "/admin/update-user") {
    const data =
      body.data && typeof body.data === "object"
        ? (body.data as Record<string, unknown>)
        : {}
    for (const role of [body.role, data.role]) {
      if (role !== undefined && role !== "user") return "ROLE_CHANGE_FORBIDDEN"
    }
    // Admin account identity/status may only be edited by its own account flow.
    if (
      Object.keys(data).some((key) =>
        ["banned", "banReason", "banExpires", "id"].includes(key)
      )
    ) {
      return "ADMIN_PROTECTED"
    }
  }
  if (targetRole === "admin" && protectedActions.has(path))
    return "ADMIN_PROTECTED"
  return "OK"
}
