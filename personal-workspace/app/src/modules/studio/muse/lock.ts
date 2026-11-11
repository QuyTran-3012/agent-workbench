import type { PrismaClient } from "@/generated/prisma/client"

export async function acquireProfile(
  db: PrismaClient,
  accountId: string,
  jobId: string
): Promise<boolean> {
  const res = await db.$executeRaw`
    UPDATE studio_muse_accounts
    SET locked_by_job_id = ${jobId}, locked_at = now()
    WHERE id = ${accountId}
      AND (
        locked_by_job_id IS NULL
        OR locked_by_job_id = ${jobId}
        OR NOT EXISTS (SELECT 1 FROM studio_jobs WHERE id = locked_by_job_id AND status = 'running')
      )
  `
  return Number(res) === 1
}

export async function releaseProfile(
  db: PrismaClient,
  accountId: string,
  jobId: string
): Promise<void> {
  await db.$executeRaw`
    UPDATE studio_muse_accounts
    SET locked_by_job_id = NULL, locked_at = NULL
    WHERE id = ${accountId} AND locked_by_job_id = ${jobId}
  `
}
