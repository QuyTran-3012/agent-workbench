import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"

export type TikTokAccountView = {
  id: string
  name: string
  position: number
  isDefault: boolean
  sessionState: "unknown" | "ok" | "expired" | "restricted" | "challenge"
  checkedAt: Date | null
  busy: boolean
  pendingJob: "login" | "check" | null
}

function stateOf(value: string): TikTokAccountView["sessionState"] {
  return value === "ok" || value === "expired" || value === "restricted" || value === "challenge"
    ? value
    : "unknown"
}

export async function listTikTokAccounts(userId: string, db: PrismaClient = prisma): Promise<TikTokAccountView[]> {
  const accounts = await db.studioTikTokAccount.findMany({ where: { userId }, orderBy: { position: "asc" } })
  if (accounts.length === 0) return []

  const pendingJobs = await db.studioJob.findMany({
    where: { userId, type: { in: ["tiktok_login", "tiktok_check"] }, status: { in: ["queued", "running"] } },
    select: { type: true, status: true, payload: true },
  })

  return accounts.map((account) => {
    const matching = pendingJobs.filter((job) =>
      typeof job.payload === "object" && job.payload !== null &&
      (job.payload as { accountId?: unknown }).accountId === account.id
    )
    const active = matching.find((job) => job.status === "running") ?? matching[0]
    const pendingJob = active?.type === "tiktok_login" ? "login" : active?.type === "tiktok_check" ? "check" : null
    return {
      id: account.id,
      name: account.name,
      position: account.position,
      isDefault: account.isDefault,
      sessionState: stateOf(account.sessionState),
      checkedAt: account.checkedAt,
      busy: Boolean(active),
      pendingJob,
    }
  })
}
