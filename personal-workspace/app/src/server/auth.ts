import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"
import { admin } from "better-auth/plugins"

import { guardAdminEndpoint } from "@/modules/access/admin-guard"
import { prisma } from "@/server/db"

export type SessionUser = {
  id: string
  name: string
  email: string
  role: "admin" | "user"
  banned: boolean | null
  image: string | null
}

const PRIVATE_IPV4 = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)\d+\.\d+(\.\d+)?$/

// Lets the app be opened by LAN IP (http://192.168.x.x:3010) without "Invalid origin" on login.
// shortcut: trusts any private-network origin, restrict to a fixed list if the app leaves the home LAN.
function trustedLanOrigins(request?: Request) {
  const origin = request?.headers.get("origin")
  if (!origin) return []
  if (origin === "http://localhost:3010") return [origin]
  try {
    const { protocol, hostname } = new URL(origin)
    return protocol === "http:" && PRIVATE_IPV4.test(hostname) ? [origin] : []
  } catch {
    return []
  }
}

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  trustedOrigins: trustedLanOrigins,
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
    transaction: true,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  session: { cookieCache: { enabled: false } },
  rateLimit: {
    enabled: process.env.NODE_ENV !== "test",
    storage: "memory",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 5 },
      "/change-password": { window: 60, max: 5 },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({
          data: {
            ...user,
            email: user.email.trim().toLowerCase(),
            role: "user",
            banned: false,
          },
        }),
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (
        (ctx.path === "/sign-up/email" || ctx.path === "/sign-in/email") &&
        typeof ctx.body?.email === "string"
      ) {
        return {
          context: {
            ...ctx,
            body: { ...ctx.body, email: ctx.body.email.trim().toLowerCase() },
          },
        }
      }
      // Avatars go through the validated setAvatar action, never straight into users.image.
      if (ctx.path === "/update-user" && ctx.body && "image" in ctx.body) {
        throw new APIError("BAD_REQUEST", { code: "IMAGE_NOT_ALLOWED" })
      }
      if (!ctx.path.startsWith("/admin/")) return

      let targetRole: string | null = null
      // This endpoint acts on sessionToken, never on an extra client-supplied userId.
      if (
        ctx.path === "/admin/revoke-user-session" &&
        typeof ctx.body?.sessionToken === "string"
      ) {
        const target = await prisma.session.findUnique({
          where: { token: ctx.body.sessionToken },
          select: { user: { select: { role: true } } },
        })
        targetRole = target?.user.role ?? null
      } else if (typeof ctx.body?.userId === "string") {
        const target = await prisma.user.findUnique({
          where: { id: ctx.body.userId },
          select: { role: true },
        })
        targetRole = target?.role ?? null
      }
      const decision = guardAdminEndpoint(ctx.path, ctx.body ?? {}, targetRole)
      if (decision !== "OK") {
        const english = !/(?:^|;\s*)locale=vi(?:;|$)/.test(
          ctx.headers?.get("cookie") ?? ""
        )
        const message =
          decision === "ADMIN_PROTECTED"
            ? english
              ? "The administrator account is protected."
              : "Tài khoản admin được bảo vệ."
            : english
              ? "Role changes are not allowed."
              : "Không được phép thay đổi vai trò."
        throw new APIError("FORBIDDEN", { code: decision, message })
      }
    }),
  },
  plugins: [
    admin({ defaultRole: "user", adminRoles: ["admin"] }),
    nextCookies(),
  ],
})
