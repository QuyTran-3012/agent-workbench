import "server-only"

import { createHash, randomBytes } from "node:crypto"
import { z } from "zod"
import { prisma } from "@/server/db"
import { getSessionUser } from "@/server/session"
import { getEnabledModules } from "@/modules/access/user-modules"
import { canAccess } from "@/modules/access/can-access"
import type { SessionUser } from "@/server/auth"

export type TasksUser = SessionUser & {
  taskToken?: { id: string; role: "planner" | "executor"; agent: string | null }
}

const tokenSelect = {
  id: true,
  name: true,
  role: true,
  agent: true,
  prefix: true,
  expiresAt: true,
  revokedAt: true,
  lastUsedAt: true,
  createdAt: true,
} as const
export type TaskTokenDTO = {
  id: string
  name: string
  role: string
  agent: string | null
  prefix: string
  expiresAt: string
  revokedAt: string | null
  lastUsedAt: string | null
  createdAt: string
}

export const CreateApiTokenSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    role: z.enum(["planner", "executor"]),
    agent: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z][a-z0-9-]{0,63}$/)
      .nullable()
      .optional(),
    days: z.number().int().min(1).max(90),
  })
  .strict()
  .refine((value) =>
    value.role === "planner" ? !value.agent : Boolean(value.agent)
  )

async function enabled(user: SessionUser) {
  return canAccess(
    { role: user.role, modules: await getEnabledModules(user.id) },
    "tasks"
  )
}

export async function tokenManagementUser() {
  // Issuance and revocation require the real browser session, never another API token.
  const user = await getSessionUser()
  return user && (await enabled(user)) ? user : null
}

export async function authenticateTaskToken(
  header: string
): Promise<TasksUser | null> {
  const match = /^Bearer (pwt_[A-Za-z0-9_-]{43})$/.exec(header)
  if (!match) return null
  const tokenHash = createHash("sha256").update(match[1]).digest("hex")
  const token = await prisma.taskApiToken.findUnique({
    where: { tokenHash },
    include: {
      owner: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          banned: true,
          image: true,
        },
      },
    },
  })
  if (
    !token ||
    token.revokedAt ||
    token.expiresAt <= new Date() ||
    token.owner.banned ||
    !["user", "admin"].includes(token.owner.role)
  )
    return null
  if (token.role !== "planner" && token.role !== "executor") return null
  const user = { ...token.owner, role: token.owner.role as SessionUser["role"] }
  if (!(await enabled(user))) return null
  await prisma.taskApiToken.updateMany({
    where: {
      id: token.id,
      revokedAt: null,
      OR: [
        { lastUsedAt: null },
        { lastUsedAt: { lt: new Date(Date.now() - 300_000) } },
      ],
    },
    data: { lastUsedAt: new Date() },
  })
  return {
    ...user,
    taskToken: { id: token.id, role: token.role, agent: token.agent },
  }
}

export async function listApiTokens() {
  const user = await tokenManagementUser()
  if (!user) return null
  const rows = await prisma.taskApiToken.findMany({
    where: { ownerId: user.id },
    select: tokenSelect,
    orderBy: [
      { revokedAt: { sort: "asc", nulls: "first" } },
      { expiresAt: "desc" },
      { createdAt: "desc" },
    ],
    take: 100,
  })
  return rows.map((row) => ({
    ...row,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    revokedAt: row.revokedAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  }))
}

export async function issueApiToken(input: unknown) {
  const user = await tokenManagementUser()
  if (!user) return { ok: false as const, code: "FORBIDDEN" }
  const parsed = CreateApiTokenSchema.safeParse(input)
  if (!parsed.success) return { ok: false as const, code: "VALIDATION" }
  const token = `pwt_${randomBytes(32).toString("base64url")}`
  const { name, role, agent, days } = parsed.data
  const row = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`tasks-token:${user.id}`}))`
    const count = await tx.taskApiToken.count({
      where: {
        ownerId: user.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    })
    if (count >= 20) return null
    return tx.taskApiToken.create({
      data: {
        ownerId: user.id,
        name,
        role,
        agent: role === "executor" ? agent! : null,
        prefix: token.slice(0, 12),
        tokenHash: createHash("sha256").update(token).digest("hex"),
        expiresAt: new Date(Date.now() + days * 86_400_000),
      },
      select: tokenSelect,
    })
  })
  if (!row) return { ok: false as const, code: "TOKEN_LIMIT" }
  return { ok: true as const, token, id: row.id }
}

export async function revokeApiToken(id: unknown) {
  const user = await tokenManagementUser()
  if (!user) return { ok: false as const, code: "FORBIDDEN" }
  if (typeof id !== "string" || !id || id.length > 128)
    return { ok: false as const, code: "VALIDATION" }
  const updated = await prisma.taskApiToken.updateMany({
    where: { id, ownerId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  return updated.count
    ? { ok: true as const }
    : { ok: false as const, code: "NOT_FOUND" }
}
