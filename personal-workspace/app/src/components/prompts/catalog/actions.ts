"use server"

import { revalidatePath } from "next/cache"
import { getPromptsAdmin, getPromptsReader } from "@/modules/prompts/access"
import {
  archivePromptEntryForAdmin,
  clearPromptAdminOverrideForAdmin,
  restorePromptEntryForAdmin,
  setPromptAdminOverrideForAdmin,
  setPromptManualTaxonomyForAdmin,
  upsertPromptUserStateForViewer,
} from "@/modules/prompts/data/service"
import type {
  PromptOverrideInput,
  PromptUserStateDTO,
} from "@/modules/prompts/data/types"

export type ActionResponse<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string }

export async function toggleFavoriteAction(
  promptId: string,
  isFavorite: boolean
): Promise<ActionResponse<PromptUserStateDTO>> {
  const viewer = await getPromptsReader()
  if (!viewer) {
    return { success: false, error: "UNAUTHORIZED" }
  }

  const res = await upsertPromptUserStateForViewer(viewer, promptId, {
    isFavorite,
  })

  if (!res.ok) {
    return { success: false, error: res.code }
  }

  revalidatePath(`/resources/prompts/${promptId}`)
  revalidatePath("/resources/prompts")
  return { success: true, data: res.data }
}

export async function savePromptNoteAction(
  promptId: string,
  note: string
): Promise<ActionResponse<PromptUserStateDTO>> {
  const viewer = await getPromptsReader()
  if (!viewer) {
    return { success: false, error: "UNAUTHORIZED" }
  }

  const res = await upsertPromptUserStateForViewer(viewer, promptId, {
    note: note.trim().length === 0 ? null : note,
  })

  if (!res.ok) {
    return {
      success: false,
      error: res.code === "VALIDATION" ? res.message : res.code,
    }
  }

  revalidatePath(`/resources/prompts/${promptId}`)
  revalidatePath("/resources/prompts")
  return { success: true, data: res.data }
}

export async function archivePromptAction(
  promptId: string
): Promise<ActionResponse<{ archived: boolean }>> {
  const admin = await getPromptsAdmin()
  if (!admin) {
    return { success: false, error: "FORBIDDEN_ADMIN_REQUIRED" }
  }

  const res = await archivePromptEntryForAdmin(admin, promptId)
  if (!res.ok) {
    return { success: false, error: res.code }
  }

  revalidatePath(`/resources/prompts/${promptId}`)
  revalidatePath("/resources/prompts")
  return { success: true, data: res.data }
}

export async function restorePromptAction(
  promptId: string
): Promise<ActionResponse<{ restored: boolean }>> {
  const admin = await getPromptsAdmin()
  if (!admin) {
    return { success: false, error: "FORBIDDEN_ADMIN_REQUIRED" }
  }

  const res = await restorePromptEntryForAdmin(admin, promptId)
  if (!res.ok) {
    return { success: false, error: res.code }
  }

  revalidatePath(`/resources/prompts/${promptId}`)
  revalidatePath("/resources/prompts")
  return { success: true, data: res.data }
}

export async function savePromptOverrideAction(
  promptId: string,
  input: PromptOverrideInput
): Promise<ActionResponse<unknown>> {
  const admin = await getPromptsAdmin()
  if (!admin) {
    return { success: false, error: "FORBIDDEN_ADMIN_REQUIRED" }
  }

  const res = await setPromptAdminOverrideForAdmin(admin, promptId, input)
  if (!res.ok) {
    return { success: false, error: res.code }
  }

  revalidatePath(`/resources/prompts/${promptId}`)
  revalidatePath("/resources/prompts")
  return { success: true, data: res.data }
}

export async function clearPromptOverrideAction(
  promptId: string
): Promise<ActionResponse<{ cleared: true }>> {
  const admin = await getPromptsAdmin()
  if (!admin) {
    return { success: false, error: "FORBIDDEN_ADMIN_REQUIRED" }
  }

  const res = await clearPromptAdminOverrideForAdmin(admin, promptId)
  if (!res.ok) {
    return { success: false, error: res.code }
  }

  revalidatePath(`/resources/prompts/${promptId}`)
  revalidatePath("/resources/prompts")
  return { success: true, data: res.data }
}

export async function savePromptTaxonomyAction(
  promptId: string,
  categories: string[],
  tags: string[]
): Promise<ActionResponse<{ updated: true }>> {
  const admin = await getPromptsAdmin()
  if (!admin) {
    return { success: false, error: "FORBIDDEN_ADMIN_REQUIRED" }
  }

  const res = await setPromptManualTaxonomyForAdmin(admin, promptId, {
    categories,
    tags,
  })

  if (!res.ok) {
    return { success: false, error: res.code }
  }

  revalidatePath(`/resources/prompts/${promptId}`)
  revalidatePath("/resources/prompts")
  return { success: true, data: res.data }
}
