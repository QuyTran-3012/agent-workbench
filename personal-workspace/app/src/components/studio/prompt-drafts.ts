import type { PipelineId } from "@/modules/studio/pipelines"

export type PromptDraft = { text: string; basis: string }
export type PromptDrafts = Partial<Record<PipelineId, PromptDraft>>

export function isDraftStale(draft: PromptDraft | undefined, active: string): boolean {
  return !!draft && draft.basis !== active
}

export function resolveSubmitPrompt(
  drafts: PromptDrafts,
  pipeline: PipelineId,
  active: string
): { ok: true; prompt: string } | { ok: false; code: "STALE" } {
  const draft = drafts[pipeline]
  if (!draft) return { ok: true, prompt: active }
  if (isDraftStale(draft, active)) return { ok: false, code: "STALE" }
  return { ok: true, prompt: draft.text }
}
