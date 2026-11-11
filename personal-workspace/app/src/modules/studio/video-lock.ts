import type { Prisma, PrismaClient } from "@/generated/prisma/client"

const VIDEO_LOCK_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 15_000,
} as const

function isTxTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const code = (err as { code?: string }).code
  if (code === "P2028") return true
  const message = String((err as { message?: string }).message ?? "")
  return (
    message.includes("Transaction already closed") ||
    message.includes("Unable to start a transaction in the given time")
  )
}

/**
 * Chạy callback trong transaction với khóa `pg_advisory_xact_lock(hashtext(videoId))`.
 * Đặt timeout dài hơn mặc định để chịu tranh chấp, và chuyển lỗi timeout (P2028) thành BUSY.
 */
export async function withVideoLock<T>(
  db: PrismaClient,
  videoId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T | { ok: false; code: "BUSY" }> {
  try {
    return await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${videoId}))`
      return fn(tx)
    }, VIDEO_LOCK_TX_OPTIONS)
  } catch (err) {
    if (isTxTimeoutError(err)) {
      return { ok: false, code: "BUSY" }
    }
    throw err
  }
}
