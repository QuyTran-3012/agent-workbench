"use server"

import fs from "node:fs/promises"
import { revalidatePath } from "next/cache"
import { getStudioUser } from "@/modules/studio/access"
import { enqueueJob } from "@/modules/studio/jobs"
import { museProfileDir } from "@/modules/studio/storage"
import { prisma } from "@/server/db"

export async function addMuseAccount(input: {
  name: string
}): Promise<
  { ok: true; id: string } | { ok: false; code: "FORBIDDEN" | "INVALID" | "DUPLICATE" }
> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  const name = input?.name?.trim()
  if (!name || name.length < 1 || name.length > 40) {
    return { ok: false, code: "INVALID" }
  }

  // Case-insensitive duplicate check for this user
  const duplicate = await prisma.studioMuseAccount.findFirst({
    where: {
      userId: user.id,
      name: { equals: name, mode: "insensitive" },
    },
  })
  if (duplicate) {
    return { ok: false, code: "DUPLICATE" }
  }

  const agg = await prisma.studioMuseAccount.aggregate({
    where: { userId: user.id },
    _max: { position: true },
    _count: { id: true },
  })

  const count = agg._count.id
  const isDefault = count === 0
  const position = count === 0 ? 0 : (agg._max.position ?? -1) + 1

  try {
    const account = await prisma.studioMuseAccount.create({
      data: {
        userId: user.id,
        name,
        position,
        isDefault,
      },
    })

    await enqueueJob(prisma, {
      userId: user.id,
      type: "muse_login",
      payload: { accountId: account.id },
    })

    revalidatePath("/youtube/settings")
    return { ok: true, id: account.id }
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: unknown }).code === "P2002"
    ) {
      return { ok: false, code: "DUPLICATE" }
    }
    throw err
  }
}

export async function reloginMuseAccount(
  id: string
): Promise<
  { ok: true; jobId: string } | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "BUSY" }
> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  const account = await prisma.studioMuseAccount.findFirst({
    where: { id, userId: user.id },
  })
  if (!account) {
    return { ok: false, code: "NOT_FOUND" }
  }

  const activeJobs = await prisma.studioJob.findMany({
    where: {
      userId: user.id,
      type: { in: ["muse_login", "muse_check"] },
      status: { in: ["queued", "running"] },
    },
    select: { payload: true },
  })

  const isBusy = activeJobs.some(
    (j) =>
      typeof j.payload === "object" &&
      j.payload !== null &&
      (j.payload as { accountId?: unknown }).accountId === id
  )
  if (isBusy) {
    return { ok: false, code: "BUSY" }
  }

  const { id: jobId } = await enqueueJob(prisma, {
    userId: user.id,
    type: "muse_login",
    payload: { accountId: id },
  })

  revalidatePath("/youtube/settings")
  return { ok: true, jobId }
}

export async function checkMuseAccount(
  id: string
): Promise<
  { ok: true; jobId: string } | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "BUSY" }
> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  const account = await prisma.studioMuseAccount.findFirst({
    where: { id, userId: user.id },
  })
  if (!account) {
    return { ok: false, code: "NOT_FOUND" }
  }

  const activeJobs = await prisma.studioJob.findMany({
    where: {
      userId: user.id,
      type: { in: ["muse_login", "muse_check"] },
      status: { in: ["queued", "running"] },
    },
    select: { payload: true },
  })

  const isBusy = activeJobs.some(
    (j) =>
      typeof j.payload === "object" &&
      j.payload !== null &&
      (j.payload as { accountId?: unknown }).accountId === id
  )
  if (isBusy) {
    return { ok: false, code: "BUSY" }
  }

  const { id: jobId } = await enqueueJob(prisma, {
    userId: user.id,
    type: "muse_check",
    payload: { accountId: id },
  })

  revalidatePath("/youtube/settings")
  return { ok: true, jobId }
}

export async function setDefaultMuseAccount(
  id: string
): Promise<{ ok: true } | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" }> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  const account = await prisma.studioMuseAccount.findFirst({
    where: { id, userId: user.id },
  })
  if (!account) {
    return { ok: false, code: "NOT_FOUND" }
  }

  await prisma.$transaction(async (tx) => {
    await tx.studioMuseAccount.updateMany({
      where: { userId: user.id, id: { not: id } },
      data: { isDefault: false },
    })
    await tx.studioMuseAccount.update({
      where: { id },
      data: { isDefault: true },
    })
  })

  revalidatePath("/youtube/settings")
  return { ok: true }
}

export async function deleteMuseAccount(
  id: string
): Promise<{ ok: true } | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "BUSY" }> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  const account = await prisma.studioMuseAccount.findFirst({
    where: { id, userId: user.id },
  })
  if (!account) {
    return { ok: false, code: "NOT_FOUND" }
  }

  // 1. Account locked by running job
  if (account.lockedByJobId) {
    const runningJob = await prisma.studioJob.findFirst({
      where: { id: account.lockedByJobId, status: "running" },
    })
    if (runningJob) {
      return { ok: false, code: "BUSY" }
    }
  }

  // 2. Active login or check job for this account
  const activeLoginOrCheck = await prisma.studioJob.findMany({
    where: {
      userId: user.id,
      type: { in: ["muse_login", "muse_check"] },
      status: { in: ["queued", "running"] },
    },
    select: { payload: true },
  })
  if (
    activeLoginOrCheck.some(
      (j) =>
        typeof j.payload === "object" &&
        j.payload !== null &&
        (j.payload as { accountId?: unknown }).accountId === id
    )
  ) {
    return { ok: false, code: "BUSY" }
  }

  // 3. Active muse_clips job for video with museAccountId = id
  const activeClipsForVideo = await prisma.studioJob.findFirst({
    where: {
      userId: user.id,
      type: "muse_clips",
      status: { in: ["queued", "running"] },
      video: {
        museAccountId: id,
      },
    },
  })
  if (activeClipsForVideo) {
    return { ok: false, code: "BUSY" }
  }

  const activeClipsWithPayload = await prisma.studioJob.findMany({
    where: {
      userId: user.id,
      type: "muse_clips",
      status: { in: ["queued", "running"] },
    },
    select: { payload: true },
  })
  if (
    activeClipsWithPayload.some((j) => {
      if (!j.payload || typeof j.payload !== "object") return false
      const p = j.payload as Record<string, unknown>
      return p.accountId === id || p.museAccountId === id
    })
  ) {
    return { ok: false, code: "BUSY" }
  }

  await prisma.$transaction(async (tx) => {
    await tx.studioMuseAccount.delete({
      where: { id },
    })

    if (account.isDefault) {
      const nextDefault = await tx.studioMuseAccount.findFirst({
        where: { userId: user.id },
        orderBy: { position: "asc" },
      })
      if (nextDefault) {
        await tx.studioMuseAccount.update({
          where: { id: nextDefault.id },
          data: { isDefault: true },
        })
      }
    }
  })

  // Delete profile directory from storage
  try {
    await fs.rm(museProfileDir(user.id, id), { recursive: true, force: true })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.warn(`[muse-accounts] Failed to remove profile directory for account ${id}: ${msg}`)
  }

  revalidatePath("/youtube/settings")
  return { ok: true }
}
