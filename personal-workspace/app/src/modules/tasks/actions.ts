"use server"

import { revalidatePath } from "next/cache"

import {
  addChecklistItemForUser,
  addTaskCommentForUser,
  approveTaskReviewForUser,
  archiveTaskForUser,
  changeTaskStatusForUser,
  claimTaskReviewForUser,
  createTaskForUser,
  deleteChecklistItemForUser,
  getTaskByIdForUser,
  getTaskByKeyForUser,
  listTaskBoardColumnForUser,
  listTaskCommentsForUser,
  listTaskHistoryForUser,
  rejectTaskReviewForUser,
  restoreTaskForUser,
  toggleChecklistItemForUser,
  updateChecklistItemForUser,
  updateTaskForUser,
  type TaskBoardColumnQueryInput,
  type TaskChecklistDeleteMutationData,
  type TaskChecklistMutationData,
  type TaskCommentMutationData,
  type TaskListCommentsOptions,
  type TaskListHistoryOptions,
  type TaskServiceResult,
} from "./service"
import type {
  AddChecklistItemInput,
  AddTaskCommentInput,
  ArchiveTaskInput,
  ChangeTaskStatusInput,
  CreateTaskInput,
  DeleteChecklistItemInput,
  RestoreTaskInput,
  TaskBoardColumnDTO,
  TaskCommentPageDTO,
  TaskDetailDTO,
  TaskDetailOptions,
  TaskHistoryPageDTO,
  TaskSummaryDTO,
  ToggleChecklistItemInput,
  UpdateChecklistItemInput,
  UpdateTaskInput,
} from "./types"

export type TaskActionResult<T> = TaskServiceResult<T>

function revalidateTaskPaths(ticketKey?: string) {
  revalidatePath("/")
  revalidatePath("/tasks")
  if (ticketKey) {
    revalidatePath(`/tasks/${ticketKey}`)
  } else {
    revalidatePath("/tasks/[ticketKey]", "page")
  }
}

export async function createTaskAction(
  input: CreateTaskInput
): Promise<TaskActionResult<TaskDetailDTO>> {
  const result = await createTaskForUser(input)
  if (result.ok) {
    revalidateTaskPaths(result.data.ticketKey)
  }
  return result
}

export async function updateTaskAction(
  taskId: string,
  input: UpdateTaskInput
): Promise<TaskActionResult<TaskDetailDTO>> {
  const result = await updateTaskForUser(taskId, input)
  if (result.ok) {
    revalidateTaskPaths(result.data.ticketKey)
  }
  return result
}

export async function changeTaskStatusAction(
  taskId: string,
  input: ChangeTaskStatusInput
): Promise<TaskActionResult<TaskSummaryDTO>> {
  const result = await changeTaskStatusForUser(taskId, input)
  if (result.ok) {
    revalidateTaskPaths(result.data.ticketKey)
  }
  return result
}

export async function archiveTaskAction(
  taskId: string,
  input: ArchiveTaskInput
): Promise<TaskActionResult<TaskDetailDTO>> {
  const result = await archiveTaskForUser(taskId, input)
  if (result.ok) {
    revalidateTaskPaths(result.data.ticketKey)
  }
  return result
}

export async function restoreTaskAction(
  taskId: string,
  input: RestoreTaskInput
): Promise<TaskActionResult<TaskDetailDTO>> {
  const result = await restoreTaskForUser(taskId, input)
  if (result.ok) {
    revalidateTaskPaths(result.data.ticketKey)
  }
  return result
}

export async function addChecklistItemAction(
  taskId: string,
  input: AddChecklistItemInput
): Promise<TaskActionResult<TaskChecklistMutationData>> {
  const result = await addChecklistItemForUser(taskId, input)
  if (result.ok) {
    revalidateTaskPaths()
  }
  return result
}

export async function updateChecklistItemAction(
  taskId: string,
  itemId: string,
  input: UpdateChecklistItemInput
): Promise<TaskActionResult<TaskChecklistMutationData>> {
  const result = await updateChecklistItemForUser(taskId, itemId, input)
  if (result.ok) {
    revalidateTaskPaths()
  }
  return result
}

export async function toggleChecklistItemAction(
  taskId: string,
  itemId: string,
  input: ToggleChecklistItemInput
): Promise<TaskActionResult<TaskChecklistMutationData>> {
  const result = await toggleChecklistItemForUser(taskId, itemId, input)
  if (result.ok) {
    revalidateTaskPaths()
  }
  return result
}

export async function deleteChecklistItemAction(
  taskId: string,
  itemId: string,
  input: DeleteChecklistItemInput
): Promise<TaskActionResult<TaskChecklistDeleteMutationData>> {
  const result = await deleteChecklistItemForUser(taskId, itemId, input)
  if (result.ok) {
    revalidateTaskPaths()
  }
  return result
}

export async function addTaskCommentAction(
  taskId: string,
  input: AddTaskCommentInput
): Promise<TaskActionResult<TaskCommentMutationData>> {
  const result = await addTaskCommentForUser(taskId, input)
  if (result.ok) {
    revalidateTaskPaths()
  }
  return result
}

export async function getTaskByIdAction(
  taskId: string,
  options?: TaskDetailOptions
): Promise<TaskActionResult<TaskDetailDTO>> {
  return getTaskByIdForUser(taskId, options)
}

export async function getTaskByKeyAction(
  ticketKey: string,
  options?: TaskDetailOptions
): Promise<TaskActionResult<TaskDetailDTO>> {
  return getTaskByKeyForUser(ticketKey, options)
}

export async function listTaskCommentsAction(
  taskId: string,
  options?: TaskListCommentsOptions
): Promise<TaskActionResult<TaskCommentPageDTO>> {
  return listTaskCommentsForUser(taskId, options)
}

export async function listTaskHistoryAction(
  taskId: string,
  options?: TaskListHistoryOptions
): Promise<TaskActionResult<TaskHistoryPageDTO>> {
  return listTaskHistoryForUser(taskId, options)
}

export async function listTaskBoardColumnAction(
  input: TaskBoardColumnQueryInput
): Promise<TaskActionResult<TaskBoardColumnDTO>> {
  return listTaskBoardColumnForUser(input)
}

export async function claimTaskReviewAction(
  taskId: string,
  input: { expectedVersion: number; reviewerAgent?: string }
): Promise<TaskActionResult<TaskDetailDTO>> {
  const result = await claimTaskReviewForUser(taskId, input)
  if (result.ok) {
    revalidateTaskPaths(result.data.ticketKey)
  }
  return result
}

export async function approveTaskReviewAction(
  taskId: string,
  input: {
    expectedVersion: number
    evidence?: string
    comment?: string
    reviewerAgent?: string
  }
): Promise<TaskActionResult<TaskDetailDTO>> {
  const result = await approveTaskReviewForUser(taskId, input)
  if (result.ok) {
    revalidateTaskPaths(result.data.ticketKey)
  }
  return result
}

export async function rejectTaskReviewAction(
  taskId: string,
  input: {
    expectedVersion: number
    reason: string
    reviewerAgent?: string
    reassignTo?: string
  }
): Promise<TaskActionResult<TaskDetailDTO>> {
  const result = await rejectTaskReviewForUser(taskId, input)
  if (result.ok) {
    revalidateTaskPaths(result.data.ticketKey)
  }
  return result
}
