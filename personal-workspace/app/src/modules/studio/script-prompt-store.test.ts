import { describe, expect, it, vi } from "vitest"

import { getScriptPrompts, saveScriptPrompt } from "./script-prompt-store"

const fakeDb = (rows: { key: string; content: string }[] = []) => ({
  studioScriptPrompt: { findMany: vi.fn().mockResolvedValue(rows), upsert: vi.fn().mockResolvedValue({}) },
})

const both = [
  { key: "muse_script", content: "stored {{content}}" },
  { key: "philosophy_system", content: "sys" },
]

describe("getScriptPrompts", () => {
  it("returns the stored content", async () => {
    expect(await getScriptPrompts(fakeDb(both) as never)).toEqual({ muse: "stored {{content}}", philoSystem: "sys" })
  })

  it("throws when a row is missing", async () => {
    await expect(getScriptPrompts(fakeDb() as never)).rejects.toThrow("muse_script")
  })

  it("throws when a row is blank", async () => {
    const db = fakeDb([both[0], { key: "philosophy_system", content: "  " }])
    await expect(getScriptPrompts(db as never)).rejects.toThrow("philosophy_system")
  })
})

describe("saveScriptPrompt", () => {
  it("upserts by key with the editor id", async () => {
    const db = fakeDb()
    await saveScriptPrompt(db as never, "philosophy_system", "new text", "u1")
    expect(db.studioScriptPrompt.upsert).toHaveBeenCalledWith({
      where: { key: "philosophy_system" },
      create: { key: "philosophy_system", content: "new text", updatedBy: "u1" },
      update: { content: "new text", updatedBy: "u1" },
    })
  })
})
