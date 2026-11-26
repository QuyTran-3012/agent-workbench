import { createHash } from "node:crypto"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { ROLE_RULES, resolvePolicy } from "./policy"
import { resolveConfigPath } from "./skills"

let dir: string
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "rules-"))
  await fs.mkdir(path.join(dir, "projects"))
  for (const f of ["global", "coding", "testing", "security"]) await fs.writeFile(path.join(dir, `${f}.md`), `# ${f}`)
  await fs.writeFile(path.join(dir, "projects/acme.md"), "# acme")
})
afterEach(() => fs.rm(dir, { recursive: true, force: true }))

describe("resolvePolicy", () => {
  it("policy layers are ordered global, role, project, task", async () => {
    const p = await resolvePolicy({ rulesDir: dir, projectKey: "acme", role: "developer", taskRules: "be careful" })
    expect(p.layers.map((l) => l.layer)).toEqual(["global", "role", "role", "project", "task"])
    expect(p.layers.map((l) => l.source)).toEqual(["global.md", "coding.md", "testing.md", "projects/acme.md", "task"])
    expect(p.layers[4].sha256).toBe(createHash("sha256").update("be careful").digest("hex"))
    expect(p.layers.map((l) => l.text)).toEqual(["# global", "# coding", "# testing", "# acme", "be careful"])
  })

  it("keeps global first for every role and skips a missing project file", async () => {
    for (const rules of Object.values(ROLE_RULES)) expect(rules[0]).toBe("global")
    const p = await resolvePolicy({ rulesDir: dir, projectKey: "none", role: "unknown-role" })
    expect(p.layers.map((l) => l.layer)).toEqual(["global"])
  })

  it("rejects a project key that could escape the rules dir", async () => {
    await expect(resolvePolicy({ rulesDir: dir, projectKey: "../global", role: "developer" })).rejects.toThrow()
  })

  it("fails closed when a required rule file is missing", async () => {
    await fs.rm(path.join(dir, "coding.md"))
    await expect(resolvePolicy({ rulesDir: dir, projectKey: "acme", role: "developer" })).rejects.toThrow()
  })

  it("a changed rule file yields a different policy hash", async () => {
    const before = await resolvePolicy({ rulesDir: dir, projectKey: "acme", role: "auditor" })
    await fs.writeFile(path.join(dir, "security.md"), "# changed")
    const after = await resolvePolicy({ rulesDir: dir, projectKey: "acme", role: "auditor" })
    expect(after.sha256).not.toBe(before.sha256)
  })

  it("rejects project keys that start with - or _ (stricter than validation.ts)", async () => {
    for (const k of ["-x", "_x", "a/b", "a.b"])
      await expect(resolvePolicy({ rulesDir: dir, projectKey: k, role: "developer" })).rejects.toThrow()
  })

  it("resolves browser-qa-engineer role with global and browser-qa rules", async () => {
    await fs.writeFile(path.join(dir, "browser-qa.md"), "# browser-qa")
    const p = await resolvePolicy({ rulesDir: dir, role: "browser-qa-engineer" })
    expect(p.layers.map((l) => l.source)).toEqual(["global.md", "browser-qa.md"])
  })

  it("global rules allow reading worktree .env and forbid docker and dev DB", async () => {
    const p = await resolvePolicy({
      rulesDir: path.dirname(resolveConfigPath("rules/global.md")),
      role: "developer",
    })
    const globalText = p.layers[0].text
    expect(globalText).toContain(".env")
    expect(globalText).toMatch(/may read.*\.env/i)
    expect(globalText).toMatch(/never edit/i)
    expect(globalText).toContain("docker")
    expect(globalText).toMatch(/never run `docker`/i)
    expect(globalText).toContain("*_dev")
    expect(globalText).toContain("*_test")
    expect(globalText).toContain("*_shadow")
    expect(globalText).toMatch(/without a dump/i)
    expect(globalText).toMatch(/printenv/)
    expect(globalText).toMatch(/\.env\.db/)
    expect(globalText).toMatch(/Any other database/)
  })
})
