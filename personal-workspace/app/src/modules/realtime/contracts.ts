export type PipelineRealtimeScope = "crawl_batch" | "ai_pipeline" | "studio_job" | string

export type PipelineRealtimeEventType =
  | "status_change"
  | "progress"
  | "event"
  | "completed"

export type PipelineRealtimeNotification = {
  scope: PipelineRealtimeScope
  channelId: string
  eventType: PipelineRealtimeEventType
  timestamp: string
  meta?: Record<string, unknown>
}

export const REALTIME_PG_CHANNEL = "personal_workspace_realtime" as const

export function serializeRealtimeNotification(
  notification: PipelineRealtimeNotification
): string {
  return JSON.stringify(notification)
}

export function deserializeRealtimeNotification(
  raw: string
): PipelineRealtimeNotification | null {
  try {
    const parsed = JSON.parse(raw)
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof parsed.scope === "string" &&
      typeof parsed.channelId === "string" &&
      typeof parsed.eventType === "string"
    ) {
      return {
        scope: parsed.scope,
        channelId: parsed.channelId,
        eventType: parsed.eventType,
        timestamp: typeof parsed.timestamp === "string" ? parsed.timestamp : new Date().toISOString(),
        meta: typeof parsed.meta === "object" && parsed.meta !== null ? parsed.meta : undefined,
      }
    }
    return null
  } catch {
    return null
  }
}
