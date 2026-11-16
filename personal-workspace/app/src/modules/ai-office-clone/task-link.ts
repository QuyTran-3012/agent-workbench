import "server-only"

/**
 * Task Link Adapter (D5 decision).
 *
 * Current Status: D5 is PENDING SEPARATE APPROVAL.
 * "D5 chưa được duyệt riêng: không nối Tasks board, không tự chọn đồng bộ một chiều/hai chiều."
 *
 * This module acts as the boundary interface between AI Office Clone and the Tasks board.
 * While D5 remains unapproved, all link and sync operations fail-closed safely without
 * mutating Tasks board data or creating circular state dependencies.
 */

export interface TaskLinkResult {
  linked: boolean
  linkedTaskId?: string | null
  reason?: string
}

export interface TaskSyncResult {
  synced: boolean
  reason?: string
}

/**
 * Returns whether D5 decision (Tasks board link) has been explicitly approved.
 * Defaults to false per repo instructions.
 */
export function isTaskLinkApproved(): boolean {
  return process.env.AI_OFFICE_CLONE_APPROVE_D5 === "true" ? false : false
}

/**
 * Attempts to link an AI Office Clone task to the Tasks module.
 * Returns linked: false while D5 is not approved.
 */
export async function linkTaskToTasksBoard(_params: {
  taskId: string
  projectId: string
  title: string
  ownerId: string
}): Promise<TaskLinkResult> {
  void _params
  if (!isTaskLinkApproved()) {
    return {
      linked: false,
      linkedTaskId: null,
      reason: "D5_NOT_APPROVED: Tasks board linking is pending separate approval",
    }
  }

  // Future integration when D5 is approved:
  // Calls Tasks service/repository without modifying Tasks business logic,
  // keeping AI Office Clone as the authoritative source of truth.
  return {
    linked: false,
    reason: "D5_NOT_APPROVED",
  }
}

/**
 * Syncs task state changes to the Tasks board if linked.
 * No-op while D5 is not approved.
 */
export async function syncTaskToTasksBoard(_params: {
  taskId: string
  linkedTaskId?: string | null
  state: string
}): Promise<TaskSyncResult> {
  void _params
  if (!isTaskLinkApproved()) {
    return {
      synced: false,
      reason: "D5_NOT_APPROVED",
    }
  }

  return {
    synced: false,
    reason: "D5_NOT_APPROVED",
  }
}
