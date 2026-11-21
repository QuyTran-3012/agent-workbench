import fsp from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { briefPath, writeTaskBriefs } from "./plan-docs"
import { parseAndValidateTasksJson } from "./validation"

describe("task briefs", () => {
  it("writes allowed files and verification commands", async () => {
    const [item] = parseAndValidateTasksJson(
      JSON.stringify([{ key: "TASK-1", title: "Add x", allowedFiles: ["src/x.ts"], verification: ["npm test"] }])
    )
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), "brief-"))
    await writeTaskBriefs(dir, [{ key: "TASK-7", item }])
    const text = await fsp.readFile(briefPath(dir, "TASK-7"), "utf8")
    expect(text).toContain("# TASK-7 — Add x")
    expect(text).toContain("- src/x.ts")
    expect(text).toContain("- npm test")
  })

  it("defaults the new fields to empty lists", () => {
    const [item] = parseAndValidateTasksJson(JSON.stringify([{ key: "TASK-1", title: "t" }]))
    expect(item.allowedFiles).toEqual([])
    expect(item.verification).toEqual([])
  })
})
