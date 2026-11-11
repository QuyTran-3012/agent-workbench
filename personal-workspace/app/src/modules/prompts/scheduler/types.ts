import type { CrawlMode, PromptSourceKey } from "../contracts"

export const VIETNAM_TIMEZONE = "Asia/Ho_Chi_Minh"
export const VIETNAM_OFFSET_HOURS = 7
export const VIETNAM_OFFSET_MINUTES = 420
export const VIETNAM_OFFSET_STRING = "+07:00"

/**
 * Day of the week representation:
 * 0 = Sunday, 1 = Monday, 2 = Tuesday, 3 = Wednesday,
 * 4 = Thursday, 5 = Friday, 6 = Saturday
 */
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6

/**
 * Configuration for a single recurring schedule rule.
 */
export interface ScheduleRule {
  /** Hour in local timezone (0 - 23) */
  hour: number
  /** Minute in local timezone (0 - 59) */
  minute: number
  /** Mode to execute (incremental_sync, check_new, reconcile_scan, etc.) */
  mode: CrawlMode
  /**
   * Day(s) of week when this rule applies.
   * If undefined/empty, runs daily.
   * 0 = Sunday, 1 = Monday, ..., 6 = Saturday.
   */
  dayOfWeek?: DayOfWeek | DayOfWeek[]
  /** IANA timezone identifier (defaults to Asia/Ho_Chi_Minh) */
  timezone?: string
  /** Whether to download media images when this schedule runs */
  downloadImagesOnSync?: boolean
  /** Whether this specific rule is active */
  enabled?: boolean
}

/**
 * Full schedule configuration for a prompt source.
 */
export interface SourceScheduleConfig {
  sourceKey: PromptSourceKey
  enabled?: boolean
  scheduleEnabled?: boolean
  timezone?: string
  downloadImagesOnSync?: boolean
  rules: ScheduleRule[]
}

/**
 * Parsed slot information.
 * Slot string identifier follows: `${sourceKey}-${mode}-${slotDateStr}`
 * e.g. "meigen-incremental_sync-2026-11-11T06:00:00+07:00"
 */
export interface ScheduledSlotInfo {
  /** Full slot identifier, e.g. meigen-incremental_sync-2026-11-11T06:00:00+07:00 */
  slotId: string
  /** The source identifier */
  sourceKey: PromptSourceKey
  /** Crawl mode for this slot */
  mode: CrawlMode
  /** The slot instant represented as a UTC Date */
  slotDate: Date
  /** Slot date formatted in local timezone ISO 8601 with offset, e.g. 2026-11-11T06:00:00+07:00 */
  slotDateIso: string
}

/**
 * Default staggered schedules for all 4 prompt sources:
 * Daily:
 *   - MeiGen: 06:00 (incremental_sync)
 *   - PromptHero: 06:15 (incremental_sync)
 *   - prompts.chat: 06:30 (incremental_sync)
 *   - YouMind: 06:45 (incremental_sync)
 * Weekly (Sunday):
 *   - MeiGen: 03:00 (reconcile_scan)
 *   - PromptHero: 03:20 (reconcile_scan)
 *   - prompts.chat: 03:40 (reconcile_scan)
 *   - YouMind: 04:00 (reconcile_scan)
 */
export const DEFAULT_SOURCE_SCHEDULES: Record<PromptSourceKey, ScheduleRule[]> = {
  meigen: [
    { hour: 6, minute: 0, mode: "incremental_sync", timezone: VIETNAM_TIMEZONE },
    { hour: 3, minute: 0, dayOfWeek: 0, mode: "reconcile_scan", timezone: VIETNAM_TIMEZONE },
  ],
  prompthero: [
    { hour: 6, minute: 15, mode: "incremental_sync", timezone: VIETNAM_TIMEZONE },
    { hour: 3, minute: 20, dayOfWeek: 0, mode: "reconcile_scan", timezone: VIETNAM_TIMEZONE },
  ],
  "prompts-chat": [
    { hour: 6, minute: 30, mode: "incremental_sync", timezone: VIETNAM_TIMEZONE },
    { hour: 3, minute: 40, dayOfWeek: 0, mode: "reconcile_scan", timezone: VIETNAM_TIMEZONE },
  ],
  youmind: [
    { hour: 6, minute: 45, mode: "incremental_sync", timezone: VIETNAM_TIMEZONE },
    { hour: 4, minute: 0, dayOfWeek: 0, mode: "reconcile_scan", timezone: VIETNAM_TIMEZONE },
  ],
}

/**
 * Result of creating a crawl batch for a scheduled slot.
 */
export interface ScheduledBatchCreated {
  batchId: string
  sourceRunIds: string[]
  slot: ScheduledSlotInfo
  triggerType: "scheduled" | "catch_up"
}

/**
 * Information about a slot that was skipped.
 */
export interface ScheduledSlotSkipped {
  slot: ScheduledSlotInfo
  reason:
    | "source_disabled"
    | "schedule_disabled"
    | "already_exists"
    | "active_run_in_progress"
    | "not_due"
  existingBatchId?: string
  existingRunId?: string
}

/**
 * Result of executing a single scheduler tick.
 */
export interface SchedulerTickResult {
  evaluatedAt: Date
  dueSlots: ScheduledSlotInfo[]
  createdBatches: ScheduledBatchCreated[]
  skippedSlots: ScheduledSlotSkipped[]
}

/**
 * Result of executing catch-up after offline/restart.
 */
export interface SchedulerCatchUpResult {
  evaluatedAt: Date
  missedSlotsDetected: number
  enqueuedBatches: ScheduledBatchCreated[]
  skippedSlots: ScheduledSlotSkipped[]
}
