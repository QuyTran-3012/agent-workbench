import { describe, it, expect } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { prepareWorktree } from "./worktree-setup"

describe("prepareWorktree", () => {
  it("does nothing without a package-lock", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-prep-"))
    await expect(prepareWorktree(dir)).resolves.toBeUndefined()
  })
  it("skips when node_modules already exists", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-prep-"))
    fs.writeFileSync(path.join(dir, "package-lock.json"), "{}")
    fs.mkdirSync(path.join(dir, "node_modules"))
    await expect(prepareWorktree(dir)).resolves.toBeUndefined()
  })
})
