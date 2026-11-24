import { createHash } from "node:crypto"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cliReportsSkillLoad,
  groupSkillRowsByRole,
  groupSkillsForDisplay,
  loadDefaultSkillRegistry,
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
  it("loads a valid registry with descriptionVi", async () => {
    const f = await write(
      `skills:\n  - id: a\n    version: "1"\n    description: "English desc"\n    descriptionVi: "Vietnamese desc"\n    implementations:\n      - { cli: claude, kind: repo-skill, path: s/a/SKILL.md, sha256: ${sha("alpha")} }\n`
    )
    const result = await loadSkillRegistry(f, root)
    expect(result).toHaveLength(1)
    expect(result[0].descriptionVi).toBe("Vietnamese desc")
  })
  it("rejects invalid appliesTo values in registry.yaml", async () => {
    const f = await write(
      `skills:\n  - id: a\n    version: "1"\n    description: d\n    appliesTo: frontend\n    implementations:\n      - { cli: claude, kind: repo-skill, path: s/a/SKILL.md, sha256: ${sha("alpha")} }\n`
    )
    await expect(loadSkillRegistry(f, root)).rejects.toThrow()
  })
  it("accepts valid appliesTo: ui in registry.yaml", async () => {
    const f = await write(
      `skills:\n  - id: a\n    version: "1"\n    description: d\n    appliesTo: ui\n    implementations:\n      - { cli: claude, kind: repo-skill, path: s/a/SKILL.md, sha256: ${sha("alpha")} }\n`
    )
    const result = await loadSkillRegistry(f, root)
    expect(result[0].appliesTo).toBe("ui")
  })
})

describe("rescanSkillRegistry", () => {
  it("upserts one row per implementation and reports issues", async () => {
    const upsert = vi.fn()
    const db = {
      $transaction: async (fn: (tx: unknown) => unknown) =>
        fn({ aiOfficeSkillRegistry: { upsert }, aiOfficeAuditLog: { create: vi.fn().mockResolvedValue({ id: "a", actor: "s", action: "x", target: "t", before: null, after: null, createdAt: new Date() }) } }),
    }
    const bad = entry({ id: "bad", implementations: [{ cli: "claude", kind: "repo-skill", path: "s/a/SKILL.md", sha256: "0".repeat(64) }] })
    const res = await rescanSkillRegistry(db as never, { registry: [entry({ description: "EN", descriptionVi: "VI" }), bad], repoRoot: root, pluginRoot: root })
    expect(res.upserted).toBe(4)
    expect(res.issues).toEqual([expect.objectContaining({ skill: "bad", code: "hash_mismatch" })])
    expect(upsert).toHaveBeenCalledTimes(4)
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ description: "EN", descriptionVi: "VI" }),
        update: expect.objectContaining({ description: "EN", descriptionVi: "VI" }),
      })
    )
  })
})

describe("groupSkillsForDisplay", () => {
  it("groups registry rows by skillId and maps roles from enabled global profiles", () => {
    const registryRows = [
      {
        skillId: "shadcn",
        version: "1",
        cli: "claude",
        sha256: "abc111",
        description: "shadcn components",
        descriptionVi: "Thành phần shadcn",
        status: "ok",
      },
      {
        skillId: "shadcn",
        version: "1",
        cli: "agy",
        sha256: "abc111",
        description: "shadcn components",
        descriptionVi: "Thành phần shadcn",
        status: "ok",
      },
      {
        skillId: "grilling",
        version: "1",
        cli: "claude",
        sha256: "def222",
        description: "Stress-test a plan",
        descriptionVi: "Chất vấn để thử độ chắc",
        status: "ok",
      },
    ]

    const profiles = [
      {
        role: "developer",
        skills: ["shadcn"],
        enabled: true,
        projectId: null,
      },
      {
        role: "ui-designer",
        skills: JSON.stringify(["shadcn"]),
        enabled: true,
        projectId: null,
      },
      {
        role: "disabled-role",
        skills: ["shadcn"],
        enabled: false,
        projectId: null,
      },
      {
        role: "project-role",
        skills: ["shadcn"],
        enabled: true,
        projectId: "proj-123",
      },
    ]

    const result = groupSkillsForDisplay(registryRows, profiles, "vi")
    expect(result).toHaveLength(2)

    // grilling has no roles
    const grilling = result.find((r) => r.skillId === "grilling")
    expect(grilling).toBeDefined()
    expect(grilling?.roles).toEqual([])
    expect(grilling?.description).toBe("Chất vấn để thử độ chắc")
    expect(grilling?.clis).toHaveLength(1)
    expect(grilling?.clis[0].cli).toBe("claude")
    expect(grilling?.hasIssues).toBe(false)

    // shadcn has developer and ui-designer
    const shadcn = result.find((r) => r.skillId === "shadcn")
    expect(shadcn).toBeDefined()
    expect(shadcn?.roles).toEqual(["developer", "ui-designer"])
    expect(shadcn?.description).toBe("Thành phần shadcn")
    expect(shadcn?.clis).toHaveLength(2)
    expect(shadcn?.clis.map((c) => c.cli)).toEqual(["claude", "agy"])
    expect(shadcn?.hasIssues).toBe(false)
  })

  it("handles locale selection and fallback", () => {
    const rows = [
      {
        skillId: "only-en",
        version: "1",
        cli: "claude",
        sha256: "123",
        description: "Only EN",
        descriptionVi: null,
        status: "ok",
      },
      {
        skillId: "only-vi",
        version: "1",
        cli: "claude",
        sha256: "456",
        description: null,
        descriptionVi: "Chỉ VI",
        status: "ok",
      },
    ]

    const viResult = groupSkillsForDisplay(rows, [], "vi")
    expect(viResult.find((r) => r.skillId === "only-en")?.description).toBe("Only EN")
    expect(viResult.find((r) => r.skillId === "only-vi")?.description).toBe("Chỉ VI")

    const enResult = groupSkillsForDisplay(rows, [], "en")
    expect(enResult.find((r) => r.skillId === "only-en")?.description).toBe("Only EN")
    expect(enResult.find((r) => r.skillId === "only-vi")?.description).toBe("Chỉ VI")
  })

  it("flags hasIssues when status != ok", () => {
    const rows = [
      {
        skillId: "broken",
        version: "1",
        cli: "codex",
        sha256: "999",
        description: "Broken skill",
        status: "hash_mismatch",
      },
    ]
    const result = groupSkillsForDisplay(rows, [])
    expect(result[0].hasIssues).toBe(true)
    expect(result[0].clis[0].status).toBe("hash_mismatch")
  })
})

describe("cliReportsSkillLoad", () => {
  it("is false for the T0 fixtures (skill load not verified)", () => {
    for (const cli of ["claude", "agy", "codex"] as const) expect(cliReportsSkillLoad(cli)).toBe(false)
  })
})

describe("groupSkillRowsByRole", () => {
  const row = (skillId: string, roles: string[], priority: Record<string, number> = {}) => ({
    skillId,
    version: "1",
    description: "",
    clis: [],
    roles,
    rolePriority: priority,
    hasIssues: false,
  })

  it("lists a multi-role skill under each role, sorts roles, and puts unassigned last", () => {
    const groups = groupSkillRowsByRole([
      row("a", ["task-planner", "system-architect"]),
      row("b", []),
      row("c", ["system-architect"]),
    ])
    expect(groups.map((g) => g.role)).toEqual(["system-architect", "task-planner", null])
    expect(groups[0].rows.map((r) => r.skillId)).toEqual(["a", "c"])
    expect(groups[1].rows.map((r) => r.skillId)).toEqual(["a"])
    expect(groups[2].rows.map((r) => r.skillId)).toEqual(["b"])
  })

  it("returns no groups for no rows", () => {
    expect(groupSkillRowsByRole([])).toEqual([])
  })
})

describe("role priority", () => {
  it("sorts skills inside a role group by their position in that role's profile", () => {
    const rows = [
      { skillId: "z", version: "1", description: "", clis: [], roles: ["dev"], rolePriority: { dev: 1 }, hasIssues: false },
      { skillId: "a", version: "1", description: "", clis: [], roles: ["dev"], rolePriority: { dev: 2 }, hasIssues: false },
    ]
    expect(groupSkillRowsByRole(rows)[0].rows.map((r) => r.skillId)).toEqual(["z", "a"])
  })

  it("derives priority from the order of skills in each profile", () => {
    const registryRows = ["s1", "s2"].map((id) => ({
      skillId: id, version: "1", cli: "claude", status: "ok", sha256: "x", description: "", descriptionVi: "",
    }))
    const rows = groupSkillsForDisplay(
      registryRows as never,
      [{ role: "dev", skills: ["s2", "s1"], enabled: true }] as never,
      "en"
    )
    expect(rows.find((r) => r.skillId === "s2")?.rolePriority).toEqual({ dev: 1 })
    expect(rows.find((r) => r.skillId === "s1")?.rolePriority).toEqual({ dev: 2 })
  })
})

describe("real skill registry", () => {
  it("loads registry.yaml and verifies playwright-cli and a11y-debugging sha256 match", async () => {
    const { registry, repoRoot, pluginRoot } = await loadDefaultSkillRegistry()
    expect(registry.length).toBeGreaterThanOrEqual(18)

    for (const skillId of ["playwright-cli", "a11y-debugging"]) {
      const e = registry.find((s) => s.id === skillId)
      expect(e, `Skill '${skillId}' missing from registry`).toBeDefined()
      expect(e?.version).toBe("1")
      expect(e?.description).toBeDefined()
      expect(e?.descriptionVi).toBeDefined()
      expect(e?.permissions).toEqual({ fs: "read", network: true })

      for (const impl of e!.implementations) {
        expect(["claude", "agy", "codex"]).toContain(impl.cli)
        expect(impl.kind).toBe("repo-skill")
        expect(impl.path).toBe(`personal-workspace/.claude/skills/${skillId}/SKILL.md`)

        const fullPath = path.resolve(repoRoot, impl.path)
        const content = (await fs.readFile(fullPath)).toString("latin1").replace(/\r\n/g, "\n")
        const actualSha = createHash("sha256").update(content, "latin1").digest("hex")
        expect(actualSha).toBe(impl.sha256)
      }

      for (const cli of ["claude", "agy", "codex"] as const) {
        const val = await validateStageSkills({
          skills: [skillId],
          cli,
          registry,
          repoRoot,
          pluginRoot,
        })
        expect(val.ok, `Skill '${skillId}' failed validation for ${cli}`).toBe(true)
      }
    }
  })
})
