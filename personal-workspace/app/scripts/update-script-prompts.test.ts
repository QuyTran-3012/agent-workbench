import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"

import { validateScriptPrompt } from "../src/modules/studio/script-prompt"
import { philoMessagesFromPromptText } from "../src/modules/studio/philosophy/prompt"
import { assertAllValid, updateScriptPrompt } from "./update-script-prompts"

const dir = path.join(__dirname, "studio-prompts")
const MUSE_NEW = path.join(dir, "muse-script.md")
const PHILO_NEW = path.join(dir, "philosophy-system.md")

function fakeDb(content: string | null) {
  const update = vi.fn(async () => ({ count: 1 }))
  const tx = {
    studioScriptPrompt: {
      findUnique: vi.fn(async () => (content === null ? null : { content })),
      updateMany: update,
    },
  }
  return { db: { $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) }, update }
}

describe("updateScriptPrompt", () => {
  it("ghi khi DB đúng bản cũ", async () => {
    const { db, update } = fakeDb("OLD")
    expect(await updateScriptPrompt(db as never, "muse_script", "OLD", "NEW")).toBe("updated")
    expect(update).toHaveBeenCalledTimes(1)
  })

  it("không ghi khi admin đã đổi bản trong DB", async () => {
    const { db, update } = fakeDb("ADMIN EDIT")
    expect(await updateScriptPrompt(db as never, "muse_script", "OLD", "NEW")).toBe("conflict")
    expect(update).not.toHaveBeenCalled()
  })

  it("unchanged khi DB đã là bản mới", async () => {
    const { db, update } = fakeDb("NEW")
    expect(await updateScriptPrompt(db as never, "muse_script", "OLD", "NEW")).toBe("unchanged")
    expect(update).not.toHaveBeenCalled()
  })

  it("conflict khi thiếu dòng", async () => {
    const { db } = fakeDb(null)
    expect(await updateScriptPrompt(db as never, "muse_script", "OLD", "NEW")).toBe("conflict")
  })
  it("không ghi đè bản admin sửa giữa lúc đọc và ghi", async () => {
    const { db, update } = fakeDb("OLD")
    update.mockResolvedValue({ count: 0 })
    expect(await updateScriptPrompt(db as never, "muse_script", "OLD", "NEW")).toBe("conflict")
    expect(update).toHaveBeenCalledWith({ where: { key: "muse_script", content: "OLD" }, data: { content: "NEW" } })
  })
})

describe("assertAllValid", () => {
  it("ném lỗi nếu bất kỳ file nào không hợp lệ", () => {
    const good = readFileSync(MUSE_NEW, "utf8")
    expect(() => assertAllValid([{ key: "muse_script", next: good }])).not.toThrow()
    expect(() =>
      assertAllValid([
        { key: "muse_script", next: good },
        { key: "philosophy_system", next: "" },
      ])
    ).toThrow(/philosophy_system/)
  })
})

describe("prompt mới", () => {
  it("muse_script qua validateScriptPrompt", () => {
    expect(validateScriptPrompt("muse_script", readFileSync(MUSE_NEW, "utf8"))).toEqual({ ok: true })
  })
  it("philosophy_system qua validateScriptPrompt và là một khối system", () => {
    const text = readFileSync(PHILO_NEW, "utf8")
    expect(validateScriptPrompt("philosophy_system", text)).toEqual({ ok: true })
    expect(text).not.toContain("\n\n---\n\n")
    expect(philoMessagesFromPromptText(text)).toHaveLength(1)
  })
})
