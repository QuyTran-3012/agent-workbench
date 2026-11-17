import { describe, expect, it } from "vitest"
import { isDraftStale, resolveSubmitPrompt, type PromptDrafts } from "./prompt-drafts"

const muse = "MUSE AUTO", philo = "PHILO AUTO"

describe("prompt drafts", () => {
  it("không mang bản sửa Muse sang Philosophy", () => {
    const d: PromptDrafts = { ai_muse: { text: "MUSE EDIT", basis: muse } }
    expect(resolveSubmitPrompt(d, "philosophy", philo)).toEqual({ ok: true, prompt: philo })
    expect(resolveSubmitPrompt(d, "ai_muse", muse)).toEqual({ ok: true, prompt: "MUSE EDIT" })
  })
  it("không mang bản sửa Philosophy sang Muse", () => {
    const d: PromptDrafts = { philosophy: { text: "PHILO EDIT", basis: philo } }
    expect(resolveSubmitPrompt(d, "ai_muse", muse)).toEqual({ ok: true, prompt: muse })
  })
  it("chặn submit khi bản sửa đã lỗi thời", () => {
    const d: PromptDrafts = { ai_muse: { text: "MUSE EDIT", basis: "OLD AUTO" } }
    expect(resolveSubmitPrompt(d, "ai_muse", muse)).toEqual({ ok: false, code: "STALE" })
    expect(isDraftStale(d.ai_muse, muse)).toBe(true)
  })
})
