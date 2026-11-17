import type { PrismaClient } from "@/generated/prisma/client"

export async function acquireProfile(
  db: PrismaClient,
  accountId: string,
  jobId: string,
  attemptToken?: string
): Promise<boolean> {
  const token = attemptToken ?? null
  const res = await db.$executeRaw`
    UPDATE studio_muse_accounts
    SET locked_by_job_id = ${jobId},
        locked_by_attempt_token = ${token},
        locked_at = now()
    WHERE id = ${accountId}
      AND (
        -- Account is completely free
        (locked_by_job_id IS NULL AND locked_by_attempt_token IS NULL)
        -- OR re-acquired by the EXACT same attempt
        OR (
          locked_by_job_id = ${jobId}
          AND (
            (${token}::text IS NOT NULL AND locked_by_attempt_token = ${token})
            OR (${token}::text IS NULL AND locked_by_attempt_token IS NULL)
          )
        )
      )
  `
  return Number(res) === 1
}

export async function releaseProfile(
  db: PrismaClient,
  accountId: string,
  jobId: string,
  attemptToken?: string
): Promise<void> {
  const token = attemptToken ?? null
  await db.$executeRaw`
    UPDATE studio_muse_accounts
    SET locked_by_job_id = NULL,
        locked_by_attempt_token = NULL,
        locked_at = NULL
    WHERE id = ${accountId}
      AND locked_by_job_id = ${jobId}
      AND (
        locked_by_attempt_token IS NOT DISTINCT FROM ${token}::text
      )
  `
}

/**
 * Retry của pg-boss chạy với executionToken mới; khoá do lần chạy trước của CHÍNH job này giữ
 * đã mồ côi (lần đó đã kết thúc), nên giải phóng để lần này lấy được. Khoá của job khác không đụng tới.
 */
export async function reclaimOwnStaleLock(
  db: PrismaClient,
  accountId: string,
  jobId: string,
  attemptToken?: string
): Promise<boolean> {
  const token = attemptToken ?? null
  const res = await db.$executeRaw`
    UPDATE studio_muse_accounts
    SET locked_by_job_id = NULL,
        locked_by_attempt_token = NULL,
        locked_at = NULL
    WHERE id = ${accountId}
      AND locked_by_job_id = ${jobId}
      AND locked_by_attempt_token IS DISTINCT FROM ${token}::text
  `
  return Number(res) === 1
}

export async function reclaimStaleProfileLock(
  db: PrismaClient,
  accountId: string,
  maxStaleAgeMs = 120_000
): Promise<boolean> {
  const res = await db.$executeRaw`
    UPDATE studio_muse_accounts
    SET locked_by_job_id = NULL,
        locked_by_attempt_token = NULL,
        locked_at = NULL
    WHERE id = ${accountId}
      AND (
        locked_at IS NULL
        OR locked_at <= now() - (${maxStaleAgeMs} * interval '1 millisecond')
      )
      AND (
        locked_by_job_id IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM studio_jobs
          WHERE id = studio_muse_accounts.locked_by_job_id
            AND status = 'running'
        )
      )
  `
  return Number(res) === 1
}

export type AcquireProfileBackoffOptions = {
  maxWaitMs?: number
  baseDelayMs?: number
  maxDelayMs?: number
  factor?: number
  sleep?: (ms: number) => Promise<void>
  shouldStop?: () => Promise<boolean> | boolean
  onWait?: (attempt: number, delayMs: number) => Promise<void> | void
  attemptToken?: string
}

export async function acquireProfileWithBackoff(
  db: PrismaClient,
  accountId: string,
  jobId: string,
  options?: AcquireProfileBackoffOptions
): Promise<boolean> {
  const maxWaitMs = options?.maxWaitMs ?? 5_000
  const baseDelayMs = options?.baseDelayMs ?? 200
  const maxDelayMs = options?.maxDelayMs ?? 1_000
  const factor = options?.factor ?? 1.5
  const sleepFn =
    options?.sleep ??
    ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)))
  const startTime = Date.now()
  let attempt = 0

  while (true) {
    if (options?.shouldStop && (await options.shouldStop())) {
      return false
    }

    const acquired = await acquireProfile(db, accountId, jobId, options?.attemptToken)
    if (acquired) {
      return true
    }

    const elapsed = Date.now() - startTime
    if (elapsed >= maxWaitMs) {
      return false
    }

    attempt++
    const delay = Math.min(
      maxDelayMs,
      Math.round(baseDelayMs * Math.pow(factor, attempt - 1)),
      maxWaitMs - elapsed
    )
    if (delay <= 0) {
      return false
    }

    if (options?.onWait) {
      await options.onWait(attempt, delay)
    }

    await sleepFn(delay)
  }
}
