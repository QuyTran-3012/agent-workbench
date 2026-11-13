import "server-only"

import {
  REALTIME_PG_CHANNEL,
  serializeRealtimeNotification,
  type PipelineRealtimeNotification,
} from "./contracts"

type RawExecutable = {
  $executeRawUnsafe: (query: string, ...values: unknown[]) => Promise<unknown>
}

/**
 * Emits a lightweight notification signal via PostgreSQL LISTEN/NOTIFY.
 * Non-blocking, fails safe without disrupting surrounding transactions.
 */
export async function notifyPipelineEvent(
  db: RawExecutable | null | undefined,
  notification: PipelineRealtimeNotification
): Promise<boolean> {
  if (!db || typeof db.$executeRawUnsafe !== "function") {
    return false
  }

  const payload = serializeRealtimeNotification(notification)
  // PostgreSQL NOTIFY payload limit is 8000 bytes
  if (Buffer.byteLength(payload, "utf8") > 7900) {
    console.warn(
      `[realtime] Notification payload exceeds safety threshold for ${notification.scope}:${notification.channelId}`
    )
    return false
  }

  try {
    await db.$executeRawUnsafe(
      "SELECT pg_notify($1, $2)",
      REALTIME_PG_CHANNEL,
      payload
    )
    return true
  } catch (err) {
    // Suppress notification errors so the primary business transaction is never rolled back
    console.warn(
      `[realtime] Failed to send PostgreSQL NOTIFY for ${notification.scope}:${notification.channelId}`,
      err instanceof Error ? err.message : String(err)
    )
    return false
  }
}
