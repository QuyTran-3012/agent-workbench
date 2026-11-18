import { createHash } from "node:crypto"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cliReportsSkillLoad,
  loadSkillRegistry,
  rescanSkillRegistry,
  validateStageSkills,
  type SkillRegistryEntry,
} from "./skills"

const sha = (s: string) => createHash("sha256").update(s).digest("hex")
let root: string

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "skills-"))
  await fs.mkdir(path.join(root, "s/a"), { recursive: true })
  await fs.writeFile(path.join(root, "s/a/SKILL.md"), "alpha")
})
afterEach(() => fs.rm(root, { recursive: true, force: true }))

const entry = (over: Partial<SkillRegistryEntry> = {}): SkillRegistryEntry => ({
  id: "a",
  version: "1",
  description: "d",
  implementations: (["claude", "agy", "codex"] as const).map((cli) => ({
    cli,
    kind: "repo-skill" as const,
    path: "s/a/SKILL.md",
    sha256: sha("alpha"),
  })),
  inputs: [],
  outputs: [],
  dependencies: [],
  permissions: {},
  ...over,
})
const validate = (skills: string[], registry: SkillRegistryEntry[], cli: "claude" | "agy" | "codex" = "claude") =>
  validateStageSkills({ skills, cli, registry, repoRoot: root, pluginRoot: root })

describe("validateStageSkills", () => {
  it("resolves a healthy skill", async () => {
    const r = await validate(["a"], [entry()])
    expect(r.ok).toBe(true)
  })

  it("blocks a missing skill", async () => {
    const r = await validate(["nope"], [entry()])
    expect(r).toMatchObject({ ok: false, issues: [{ skill: "nope", code: "missing" }] })
  })

  it("blocks a skill whose SKILL.md hash changed", async () => {
    await fs.writeFile(path.join(root, "s/a/SKILL.md"), "tampered")
    const r = await validate(["a"], [entry()])
    expect(r).toMatchObject({ ok: false, issues: [{ code: "hash_mismatch" }] })
  })

  it("matches the LF hash when the checkout has CRLF line endings", async () => {
    await fs.writeFile(path.join(root, "s/a/SKILL.md"), "a\r\nb\r\n")
    const r = await validate(["a"], [entry({ implementations: entry().implementations.map((i) => ({ ...i, sha256: sha("a\nb\n") })) })])
    expect(r.ok).toBe(true)
  })

  it("blocks a path that resolves outside repoRoot", async () => {
    const e = entry({
      implementations: [{ cli: "claude", kind: "repo-skill", path: "../../x/SKILL.md", sha256: sha("alpha") }],
    })
    const r = await validate(["a"], [e])
    expect(r).toMatchObject({ ok: false, issues: [{ code: "path_outside_root" }] })
  })

  it("blocks a symlink that escapes repoRoot", async () => {
    const outside = await fs.mkdtemp(path.join(os.tmpdir(), "outside-"))
    await fs.writeFile(path.join(outside, "SKILL.md"), "alpha")
    try {
      await fs.symlink(outside, path.join(root, "s/link"), "junction")
    } catch {
      await fs.rm(outside, { recursive: true, force: true })
      return // symlinks not permitted on this machine
    }
    const e = entry({
      implementations: [{ cli: "claude", kind: "repo-skill", path: "s/link/SKILL.md", sha256: sha("alpha") }],
    })
    const r = await validate(["a"], [e])
    await fs.rm(outside, { recursive: true, force: true })
    expect(r).toMatchObject({ ok: false, issues: [{ code: "path_outside_root" }] })
  })

  it("blocks a claude-plugin skill for agy or codex", async () => {
    const e = entry({ implementations: [{ cli: "claude", kind: "claude-plugin", path: "s/a/SKILL.md", sha256: sha("alpha") }] })
    expect((await validate(["a"], [e], "claude")).ok).toBe(true)
    for (const cli of ["agy", "codex"] as const)
      expect(await validate(["a"], [e], cli)).toMatchObject({ ok: false, issues: [{ code: "plugin_requires_claude" }] })
  })

  it("blocks a repo skill with no implementation for the cli", async () => {
    const e = entry({ implementations: [{ cli: "claude", kind: "repo-skill", path: "s/a/SKILL.md", sha256: sha("alpha") }] })
    expect(await validate(["a"], [e], "codex")).toMatchObject({ ok: false, issues: [{ code: "cli_incompatible" }] })
  })

  it("blocks when a dependency skill is missing", async () => {
    const r = await validate(["a"], [entry({ dependencies: ["ghost"] })])
    expect(r).toMatchObject({ ok: false, issues: [{ skill: "ghost", code: "dependency_missing" }] })
  })

  it("resolves dependencies once, even with a cycle", async () => {
    const b = entry({ id: "b", dependencies: ["a"] })
    const a = entry({ dependencies: ["b"] })
    const r = await validate(["a"], [a, b])
    expect(r.ok && r.resolved.map((x) => x.id).sort()).toEqual(["a", "b"])
  })
})

describe("loadSkillRegistry", () => {
  const write = async (text: string) => {
    const f = path.join(root, "registry.yaml")
    await fs.writeFile(f, text)
    return f
  }
  it("throws on malformed YAML", async () => {
    await expect(loadSkillRegistry(await write("skills: [\n  - id: a: b"), root)).rejects.toThrow()
  })
  it("throws on unknown keys (strict)", async () => {
    const f = await write(
      `skills:\n  - id: a\n    version: "1"\n    description: d\n    extra: 1\n    implementations: []\n`
    )
    await expect(loadSkillRegistry(f, root)).rejects.toThrow()
  })
  it("loads a valid registry", async () => {
    const f = await write(
      `skills:\n  - id: a\n    version: "1"\n    description: d\n    implementations:\n      - { cli: claude, kind: repo-skill, path: s/a/SKILL.md, sha256: ${sha("alpha")} }\n`
    )
    expect(await loadSkillRegistry(f, root)).toHaveLength(1)
  })
})

describe("rescanSkillRegistry", () => {
  it("upserts one row per implementation and reports issues", async () => {
    const upsert = vi.fn()
    const db = {
      $transaction: async (fn: (tx: unknown) => unknown) =>
        fn({ aiOfficeCloneSkillRegistry: { upsert }, aiOfficeCloneAuditLog: { create: vi.fn().mockResolvedValue({ id: "a", actor: "s", action: "x", target: "t", before: null, after: null, createdAt: new Date() }) } }),
    }
    const bad = entry({ id: "bad", implementations: [{ cli: "claude", kind: "repo-skill", path: "s/a/SKILL.md", sha256: "0".repeat(64) }] })
    const res = await rescanSkillRegistry(db as never, { registry: [entry(), bad], repoRoot: root, pluginRoot: root })
    expect(res.upserted).toBe(4)
    expect(res.issues).toEqual([expect.objectContaining({ skill: "bad", code: "hash_mismatch" })])
    expect(upsert).toHaveBeenCalledTimes(4)
  })
})

describe("cliReportsSkillLoad", () => {
  it("is false for the T0 fixtures (skill load not verified)", () => {
    for (const cli of ["claude", "agy", "codex"] as const) expect(cliReportsSkillLoad(cli)).toBe(false)
  })
})
