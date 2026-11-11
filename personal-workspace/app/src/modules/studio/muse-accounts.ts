import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"

export type MuseAccountView = {
  id: string
  name: string
  position: number
  isDefault: boolean
  sessionState: "unknown" | "ok" | "expired" | "restricted"
  checkedAt: Date | null
  busy: boolean
  pendingJob: "login" | "check" | null
}

export async function listMuseAccounts(
  userId: string,
  db: PrismaClient = prisma
): Promise<MuseAccountView[]> {
  const accounts = await db.studioMuseAccount.findMany({
    where: { userId },
    orderBy: { position: "asc" },
  })

  if (accounts.length === 0) {
    return []
  }

  const lockedJobIds = accounts
    .map((a) => a.lockedByJobId)
    .filter((id): id is string => Boolean(id))

  let runningJobIds = new Set<string>()
  if (lockedJobIds.length > 0) {
    const runningJobs = await db.studioJob.findMany({
      where: {
        id: { in: lockedJobIds },
        status: "running",
      },
      select: { id: true },
    })
    runningJobIds = new Set(runningJobs.map((j) => j.id))
  }

  const pendingJobs = await db.studioJob.findMany({
    where: {
      userId,
      type: { in: ["muse_login", "muse_check"] },
      status: { in: ["queued", "running"] },
    },
    select: {
      id: true,
      type: true,
      status: true,
      payload: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  })

  return accounts.map((acc) => {
    const isBusy = Boolean(acc.lockedByJobId && runningJobIds.has(acc.lockedByJobId))

    // Find if there is a pending login or check job for this account
    // Prioritize running jobs first, then newest
    const matchingJobs = pendingJobs.filter(
      (j) =>
        typeof j.payload === "object" &&
        j.payload !== null &&
        (j.payload as { accountId?: unknown }).accountId === acc.id
    )

    let pendingJob: "login" | "check" | null = null
    if (matchingJobs.length > 0) {
      const activeJob =
        matchingJobs.find((j) => j.status === "running") ?? matchingJobs[0]
      if (activeJob.type === "muse_login") {
        pendingJob = "login"
      } else if (activeJob.type === "muse_check") {
        pendingJob = "check"
      }
    }

    const state =
      acc.sessionState === "ok" ||
      acc.sessionState === "expired" ||
      acc.sessionState === "restricted"
        ? acc.sessionState
        : "unknown"

    return {
      id: acc.id,
      name: acc.name,
      position: acc.position,
      isDefault: acc.isDefault,
      sessionState: state,
      checkedAt: acc.checkedAt,
      busy: isBusy,
      pendingJob,
    }
  })
}

export function museRotationOrder(
  accounts: Array<{ id: string; position: number }>,
  selectedId: string | null
): string[] {
  const sorted = [...accounts].sort((a, b) => a.position - b.position)
  if (!selectedId) {
    return sorted.map((a) => a.id)
  }

  const index = sorted.findIndex((a) => a.id === selectedId)
  if (index === -1) {
    return sorted.map((a) => a.id)
  }

  const selected = sorted[index]
  const rest = sorted.filter((_, i) => i !== index)
  return [selected.id, ...rest.map((a) => a.id)]
}
