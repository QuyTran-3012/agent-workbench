import "server-only"

import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"

import {
  authorizePersonalPromptStateAccess,
  authorizePromptsAdmin,
  authorizePromptsRead,
  authorizeViewerForAdminAction,
  authorizeViewerForCatalogRead,
  type PromptsAccessViewer,
} from "../access"
import {
  createCrawlBatchWithRuns,
  listCrawlEvents,
  type CreateCrawlBatchInput,
  type CreateCrawlBatchResult,
} from "./crawl-repo"
import {
  archivePromptEntry,
  clearPromptAdminOverride,
  getPromptDetail,
  getPromptUserState,
  listPrompts,
  restorePromptEntry,
  setPromptAdminOverride,
  setPromptManualTaxonomy,
  upsertPromptUserState,
} from "./prompts-repo"
import {
  ensurePromptSources,
  listPromptSources,
  updatePromptSourceConfig,
  type PromptSourceDTO,
  type UpdatePromptSourceConfigInput,
} from "./sources"
import type {
  CrawlEventLevel,
  PromptDetailDTO,
  PromptListQuery,
  PromptListResult,
  PromptOverrideDTO,
  PromptOverrideInput,
  PromptSourceKey,
  PromptUserStateDTO,
  PromptUserStateInput,
} from "./types"

export type PromptsServiceFailure =
  | { ok: false; code: "UNAUTHENTICATED" }
  | { ok: false; code: "FORBIDDEN" }
  | { ok: false; code: "NOT_FOUND" }
  | { ok: false; code: "VALIDATION"; message: string }

export type PromptsServiceResult<T> =
  { ok: true; data: T } | PromptsServiceFailure

export async function listPromptsForViewer(
  viewer: PromptsAccessViewer | null,
  query: PromptListQuery = {},
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<PromptListResult>> {
  const auth = authorizeViewerForCatalogRead(viewer)
  if (!auth.ok) return auth
  const result = await listPrompts(db, auth.viewer.id, query)
  return { ok: true, data: result }
}

export async function getPromptDetailForViewer(
  viewer: PromptsAccessViewer | null,
  promptId: string,
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<PromptDetailDTO>> {
  const auth = authorizeViewerForCatalogRead(viewer)
  if (!auth.ok) return auth
  const detail = await getPromptDetail(db, auth.viewer.id, promptId)
  if (!detail) return { ok: false, code: "NOT_FOUND" }
  return { ok: true, data: detail }
}

export async function getPromptUserStateForViewer(
  viewer: PromptsAccessViewer | null,
  promptId: string,
  targetUserId?: string,
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<PromptUserStateDTO | null>> {
  const ownerId = targetUserId ?? viewer?.id ?? ""
  const auth = authorizePersonalPromptStateAccess(viewer, ownerId)
  if (!auth.ok) return auth
  const state = await getPromptUserState(db, auth.userId, promptId)
  return { ok: true, data: state }
}

export async function upsertPromptUserStateForViewer(
  viewer: PromptsAccessViewer | null,
  promptId: string,
  input: PromptUserStateInput,
  targetUserId?: string,
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<PromptUserStateDTO>> {
  const ownerId = targetUserId ?? viewer?.id ?? ""
  const auth = authorizePersonalPromptStateAccess(viewer, ownerId)
  if (!auth.ok) return auth
  try {
    const saved = await upsertPromptUserState(db, auth.userId, promptId, input)
    if (!saved) return { ok: false, code: "NOT_FOUND" }
    return { ok: true, data: saved }
  } catch (err) {
    if (err instanceof Error && err.message === "NOTE_TOO_LONG") {
      return {
        ok: false,
        code: "VALIDATION",
        message: "Note exceeds max length",
      }
    }
    throw err
  }
}

export async function listPromptSourcesForViewer(
  viewer: PromptsAccessViewer | null,
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<PromptSourceDTO[]>> {
  const auth = authorizeViewerForCatalogRead(viewer)
  if (!auth.ok) return auth
  await ensurePromptSources(db)
  const sources = await listPromptSources(db)
  return { ok: true, data: sources }
}

export async function updatePromptSourceConfigForAdmin(
  viewer: PromptsAccessViewer | null,
  key: PromptSourceKey,
  input: UpdatePromptSourceConfigInput,
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<PromptSourceDTO>> {
  const auth = authorizeViewerForAdminAction(viewer)
  if (!auth.ok) return auth
  await ensurePromptSources(db)
  const updated = await updatePromptSourceConfig(db, key, input)
  return { ok: true, data: updated }
}

export async function setPromptAdminOverrideForAdmin(
  viewer: PromptsAccessViewer | null,
  promptId: string,
  input: PromptOverrideInput,
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<PromptOverrideDTO>> {
  const auth = authorizeViewerForAdminAction(viewer)
  if (!auth.ok) return auth
  const saved = await setPromptAdminOverride(
    db,
    promptId,
    auth.viewer.id,
    input
  )
  if (!saved) return { ok: false, code: "NOT_FOUND" }
  return { ok: true, data: saved }
}

export async function clearPromptAdminOverrideForAdmin(
  viewer: PromptsAccessViewer | null,
  promptId: string,
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<{ cleared: true }>> {
  const auth = authorizeViewerForAdminAction(viewer)
  if (!auth.ok) return auth
  const ok = await clearPromptAdminOverride(db, promptId)
  if (!ok) return { ok: false, code: "NOT_FOUND" }
  return { ok: true, data: { cleared: true } }
}

export async function setPromptManualTaxonomyForAdmin(
  viewer: PromptsAccessViewer | null,
  promptId: string,
  input: { categories?: readonly string[]; tags?: readonly string[] },
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<{ updated: true }>> {
  const auth = authorizeViewerForAdminAction(viewer)
  if (!auth.ok) return auth
  const ok = await setPromptManualTaxonomy(db, promptId, input)
  if (!ok) return { ok: false, code: "NOT_FOUND" }
  return { ok: true, data: { updated: true } }
}

export async function archivePromptEntryForAdmin(
  viewer: PromptsAccessViewer | null,
  promptId: string,
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<{ archived: boolean }>> {
  const auth = authorizeViewerForAdminAction(viewer)
  if (!auth.ok) return auth
  const archived = await archivePromptEntry(db, promptId, auth.viewer.id)
  return { ok: true, data: { archived } }
}

export async function restorePromptEntryForAdmin(
  viewer: PromptsAccessViewer | null,
  promptId: string,
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<{ restored: boolean }>> {
  const auth = authorizeViewerForAdminAction(viewer)
  if (!auth.ok) return auth
  const restored = await restorePromptEntry(db, promptId)
  return { ok: true, data: { restored } }
}

export async function createCrawlBatchForAdmin(
  viewer: PromptsAccessViewer | null,
  input: Omit<CreateCrawlBatchInput, "triggeredById">,
  db: PrismaClient = prisma
): Promise<PromptsServiceResult<CreateCrawlBatchResult>> {
  const auth = authorizeViewerForAdminAction(viewer)
  if (!auth.ok) return auth
  const res = await createCrawlBatchWithRuns(db, {
    ...input,
    triggeredById: auth.viewer.id,
  })
  return { ok: true, data: res }
}

export async function listCrawlEventsForAdmin(
  viewer: PromptsAccessViewer | null,
  query: {
    batchId: string
    sourceRunId?: string
    level?: CrawlEventLevel
    page?: number
    pageSize?: number
  },
  db: PrismaClient = prisma
) {
  const auth = authorizeViewerForAdminAction(viewer)
  if (!auth.ok) return auth
  const page = await listCrawlEvents(db, query)
  return { ok: true as const, data: page }
}

export async function listPromptsForSession(query: PromptListQuery = {}) {
  const auth = await authorizePromptsRead()
  if (!auth.ok) return auth
  return listPromptsForViewer(auth.viewer, query)
}

export async function getPromptDetailForSession(promptId: string) {
  const auth = await authorizePromptsRead()
  if (!auth.ok) return auth
  return getPromptDetailForViewer(auth.viewer, promptId)
}

export async function setPromptOverrideForSession(
  promptId: string,
  input: PromptOverrideInput
) {
  const auth = await authorizePromptsAdmin()
  if (!auth.ok) return auth
  return setPromptAdminOverrideForAdmin(auth.viewer, promptId, input)
}
