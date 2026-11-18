"use server"

import fs from "node:fs/promises"
import { revalidatePath } from "next/cache"
import { getStudioUser } from "@/modules/studio/access"
import { enqueueJob } from "@/modules/studio/jobs"
import { tiktokProfileDir } from "@/modules/studio/storage"
import { prisma } from "@/server/db"

type AccountError = "FORBIDDEN" | "NOT_FOUND" | "INVALID" | "DUPLICATE" | "BUSY"
type AccountResult = { ok: true; id?: string; jobId?: string } | { ok: false; code: AccountError }

async function getOwnedAccount(id: string) {
  const user = await getStudioUser()
  if (!user) return { user: null, account: null }
  const account = await prisma.studioTikTokAccount.findFirst({ where: { id, userId: user.id } })
  return { user, account }
}

async function hasActiveJob(userId: string, accountId: string): Promise<boolean> {
  const jobs = await prisma.studioJob.findMany({
    where: { userId, type: { in: ["tiktok_login", "tiktok_check"] }, status: { in: ["queued", "running"] } },
    select: { payload: true },
  })
  return jobs.some((job) => typeof job.payload === "object" && job.payload !== null && (job.payload as { accountId?: unknown }).accountId === accountId)
}

export async function addTikTokAccount(input: { name: string }): Promise<AccountResult> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  const name = input?.name?.trim()
  if (!name || name.length > 40) return { ok: false, code: "INVALID" }
  const duplicate = await prisma.studioTikTokAccount.findFirst({ where: { userId: user.id, name: { equals: name, mode: "insensitive" } } })
  if (duplicate) return { ok: false, code: "DUPLICATE" }
  const agg = await prisma.studioTikTokAccount.aggregate({ where: { userId: user.id }, _max: { position: true }, _count: { id: true } })
  const account = await prisma.studioTikTokAccount.create({
    data: { userId: user.id, name, position: agg._count.id === 0 ? 0 : (agg._max.position ?? -1) + 1, isDefault: agg._count.id === 0 },
    select: { id: true },
  })
  const job = await enqueueJob(prisma, { userId: user.id, type: "tiktok_login", payload: { accountId: account.id } })
  revalidatePath("/youtube/settings")
  return { ok: true, id: account.id, jobId: job.id }
}

export async function reloginTikTokAccount(id: string): Promise<AccountResult> {
  const { user, account } = await getOwnedAccount(id)
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!account) return { ok: false, code: "NOT_FOUND" }
  if (await hasActiveJob(user.id, id)) return { ok: false, code: "BUSY" }
  const job = await enqueueJob(prisma, { userId: user.id, type: "tiktok_login", payload: { accountId: id } })
  revalidatePath("/youtube/settings")
  return { ok: true, jobId: job.id }
}

export async function checkTikTokAccount(id: string): Promise<AccountResult> {
  const { user, account } = await getOwnedAccount(id)
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!account) return { ok: false, code: "NOT_FOUND" }
  if (await hasActiveJob(user.id, id)) return { ok: false, code: "BUSY" }
  const job = await enqueueJob(prisma, { userId: user.id, type: "tiktok_check", payload: { accountId: id } })
  revalidatePath("/youtube/settings")
  return { ok: true, jobId: job.id }
}

export async function setDefaultTikTokAccount(id: string): Promise<AccountResult> {
  const { user, account } = await getOwnedAccount(id)
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!account) return { ok: false, code: "NOT_FOUND" }
  await prisma.$transaction(async (tx) => {
    await tx.studioTikTokAccount.updateMany({ where: { userId: user.id }, data: { isDefault: false } })
    await tx.studioTikTokAccount.update({ where: { id }, data: { isDefault: true } })
  })
  revalidatePath("/youtube/settings")
  return { ok: true }
}

export async function deleteTikTokAccount(id: string): Promise<AccountResult> {
  const { user, account } = await getOwnedAccount(id)
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!account) return { ok: false, code: "NOT_FOUND" }
  if (await hasActiveJob(user.id, id)) return { ok: false, code: "BUSY" }
  const activePublish = await prisma.studioTikTokPublish.findFirst({ where: { accountId: id, status: { in: ["queued", "running", "awaiting_user"] } }, select: { id: true } })
  if (activePublish) return { ok: false, code: "BUSY" }
  await prisma.$transaction(async (tx) => {
    await tx.studioTikTokAccount.delete({ where: { id } })
    if (account.isDefault) {
      const next = await tx.studioTikTokAccount.findFirst({ where: { userId: user.id }, orderBy: { position: "asc" } })
      if (next) await tx.studioTikTokAccount.update({ where: { id: next.id }, data: { isDefault: true } })
    }
  })
  await fs.rm(tiktokProfileDir(user.id, id), { recursive: true, force: true }).catch(() => {})
  revalidatePath("/youtube/settings")
  return { ok: true }
}
