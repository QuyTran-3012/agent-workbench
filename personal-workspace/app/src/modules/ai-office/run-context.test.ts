import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import fsp from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { buildRulesManifest, captureRunContext, selectStageContext, copySkillResources, resolveRulesMode, resolveMemoryMode, formatProjectMemoryPromptBlock } from "./run-context"
import { sha256Lf } from "./rule-index"
import { summarizePolicySnapshot } from "./policy"
import type { ResolvedSkill } from "./skills"

let dir: string
beforeEach(async () => { dir = await fsp.mkdtemp(path.join(os.tmpdir(), "rules-context-")) })
afterEach(async () => { vi.unstubAllEnvs(); await fsp.rm(dir, { recursive: true, force: true }) })

async function catalogue(extra: Record<string, unknown>[] = []) {
  const rules: Record<string, unknown>[] = [
    { id: "core", path: "global.md", layer: "core", priority: 1000, always: true },
    { id: "coding", path: "coding.md", layer: "project", priority: 20 },
    { id: "testing", path: "testing.md", layer: "test", priority: 10 },
    ...extra,
  ].map((r) => ({ version: 1, summary: "rule", ...r }))
  for (const r of rules) await fsp.writeFile(path.join(dir, r.path as string), `Original ${r.id}\r\n`)
  await fsp.writeFile(path.join(dir, "index.yaml"), JSON.stringify({ version: 1, rules }))
}
const capture = (mode: "on" | "shadow" | "off" = "on") => captureRunContext({
  mode, rulesDir: dir, projectId: "p1", taskId: "t1", stages: [{ stage: "implementation", role: "developer" }],
})

describe("frozen run context", () => {
  it("defaults off independently of selective rerun", () => {
    vi.stubEnv("AI_OFFICE_SELECTIVE_RERUN", "on")
    vi.stubEnv("AI_OFFICE_RULES_MODE", "")
    expect(resolveRulesMode()).toBe("off")
    expect(resolveRulesMode("shadow")).toBe("shadow")
  })

  it("freezes LF bytes and baseline hashes; resume never reads mutated sources", async () => {
    await catalogue()
    const context = await capture()
    const before = JSON.stringify(context)
    await fsp.writeFile(path.join(dir, "global.md"), "replacement")
    await fsp.unlink(path.join(dir, "coding.md"))
    const selected = selectStageContext(JSON.parse(before), "implementation", "developer")
    expect(selected.snapshotText).toContain("Original core")
    expect(selected.selected.every((r) => sha256Lf(r.text) === r.sha256)).toBe(true)
    expect(JSON.stringify(context)).toBe(before)
    expect(context.schemaVersion).toBe(2)
  })

  it("blocks required missing, conflicting and oversized rules; shadow only records diagnostics", async () => {
    await catalogue()
    await fsp.unlink(path.join(dir, "coding.md"))
    await expect(capture()).rejects.toThrow(/missing/i)
    expect((await capture("shadow")).selectionDiagnostics.join()).toMatch(/missing/i)
    await catalogue([{ id: "conflict", path: "extra.md", layer: "case", priority: 1000 }])
    await expect(capture()).rejects.toThrow(/priority/i)
    await catalogue()
    await fsp.writeFile(path.join(dir, "global.md"), "x".repeat(16001))
    await expect(capture()).rejects.toThrow(/budget/i)
    expect((await capture("shadow")).verification).toBe("unverified")
  })

  it("adds diff applicability from frozen catalogue without expanding grants", async () => {
    await catalogue([{ id: "syntax", path: "syntax.md", layer: "syntax", priority: 40, stages: ["implementation"], match: { any: [{ paths: ["app/**/*.tsx"] }] } }])
    const context = await capture()
    await fsp.writeFile(path.join(dir, "syntax.md"), "mutated syntax")
    const before = JSON.stringify(context)
    const selected = selectStageContext(context, "implementation", "developer", ["app/new.tsx"])
    expect(selected.snapshotText).toContain("Original syntax")
    expect(selected.selected.map((r) => r.id)).toEqual(expect.arrayContaining(context.ruleManifest.map((r) => r.id)))
    expect(context.permissionSnapshot.allowedFiles).toEqual([])
    expect(JSON.stringify(context)).toBe(before)
    expect(() => selectStageContext(context, "implementation", "auditor")).toThrow(/frozen/)
  })

  it("retry recaptures current source and records added/removed/changed IDs", async () => {
    await catalogue()
    const previous = await capture()
    await fsp.writeFile(path.join(dir, "global.md"), "current core")
    const retry = await captureRunContext({ mode: "on", rulesDir: dir, projectId: "p1", taskId: "t1", stages: [{ stage: "implementation", role: "developer" }], previous, sourceRunId: "r1" })
    expect(retry.delta).toEqual({ sourceRunId: "r1", added: [], removed: [], changed: ["core"] })
    expect(previous.ruleManifest[0].text).toBe("Original core\n")
    expect(retry.ruleManifest[0].text).toBe("current core")
    const index = JSON.parse(await fsp.readFile(path.join(dir, "index.yaml"), "utf8"))
    index.rules[0].version = 2
    await fsp.writeFile(path.join(dir, "index.yaml"), JSON.stringify(index))
    const versionRetry = await captureRunContext({ mode: "on", rulesDir: dir, projectId: "p1", taskId: "t1", stages: [{ stage: "implementation", role: "developer" }], previous: retry })
    expect(versionRetry.delta?.changed).toEqual(["core"])
  })

  it("summary strips frozen catalogue, project and selected text recursively", async () => {
    await catalogue()
    await fsp.mkdir(path.join(dir, "projects"))
    await fsp.writeFile(path.join(dir, "projects/proj.md"), "PRIVATE PROJECT RULE")
    const context = await captureRunContext({ mode: "on", rulesDir: dir, projectId: "p1", metadata: { projectKey: "proj" }, stages: [{ stage: "implementation", role: "developer" }] })
    const summary = JSON.stringify(summarizePolicySnapshot({ runContext: context }))
    expect(summary).not.toContain("PRIVATE PROJECT RULE")
    expect(summary).not.toContain("Original core")
    expect(summary).toContain(context.indexDigest)
  })

  it("projects artifact manifests to identities, hashes and rule metadata without copying frozen text", async () => {
    await catalogue()
    const context = await capture()
    context.delta = { sourceRunId: "previous", added: ["core"], removed: [], changed: [] }
    context.projectRule = { text: "PRIVATE PROJECT RULE" }
    const original = JSON.stringify(context)
    const selection = selectStageContext(context, "implementation", "developer")
    const manifest = JSON.parse(JSON.stringify(buildRulesManifest(context, {
      stage: "implementation", role: "developer", taskRunId: "r1", agentRunId: "ar1",
      baseCommit: "a".repeat(40), inputTreeHash: "b".repeat(40), selection,
    })))
    expect(manifest).toMatchObject({
      schemaVersion: 2, mode: "on", projectId: "p1", taskId: "t1", taskRunId: "r1", agentRunId: "ar1",
      baseCommit: "a".repeat(40), inputTreeHash: "b".repeat(40), indexDigest: context.indexDigest,
      policyDigest: selection.policyDigest, delta: context.delta,
    })
    expect(manifest.ruleManifest).toEqual(selection.selected.map((rule) => ({
      id: rule.id, version: rule.version, sha256: rule.sha256, source: rule.source, selectionReason: rule.selectionReason,
    })))
    expect(JSON.stringify(manifest)).not.toMatch(/Original|PRIVATE|"text"|"catalogue"|"stages"|"metadata"/)
    expect(JSON.stringify(context)).toBe(original)
  })

  it("blocks a newly applicable required rule that exceeds budget", async () => {
    await catalogue([{ id: "large", path: "large.md", layer: "syntax", priority: 40, stages: ["implementation"], match: { any: [{ paths: ["app/**/*.tsx"] }] } }])
    await fsp.writeFile(path.join(dir, "large.md"), "x".repeat(17000))
    const context = await capture()
    expect(() => selectStageContext(context, "implementation", "developer", ["app/new.tsx"])).toThrow(/budget/)
  })

  it("rejects frozen hash corruption", async () => {
    await catalogue()
    const context = await capture()
    context.stages.implementation.selected[0].text = "tampered"
    expect(() => selectStageContext(context, "implementation", "developer")).toThrow(/hash/)
  })

  it("copies skill resources with relative paths, verifies SKILL hash and rejects symlinks", async () => {
    const source = path.join(dir, "skill")
    await fsp.mkdir(path.join(source, "references"), { recursive: true })
    await fsp.writeFile(path.join(source, "SKILL.md"), "Read references/guide.md\r\n")
    await fsp.writeFile(path.join(source, "references/guide.md"), "Guide")
    const skill = { id: "test", version: "1", path: path.join(source, "SKILL.md"), sha256: sha256Lf("Read references/guide.md\n") } as ResolvedSkill
    const target = await copySkillResources(skill, path.join(dir, "copy"))
    expect(await fsp.readFile(path.join(path.dirname(target), "references/guide.md"), "utf8")).toBe("Guide")
    await fsp.writeFile(skill.path, "changed")
    await expect(copySkillResources(skill, path.join(dir, "bad"))).rejects.toThrow(/hash/)
    await fsp.writeFile(skill.path, "Read references/guide.md\n")
    await fsp.symlink(path.join(source, "SKILL.md"), path.join(source, "link"))
    await expect(copySkillResources(skill, path.join(dir, "links"))).rejects.toThrow(/symlink/)
  })

  it("resolveMemoryMode defaults to off and rejects non-on values", () => {
    vi.stubEnv("AI_OFFICE_MEMORY_MODE", "")
    expect(resolveMemoryMode()).toBe("off")
    expect(resolveMemoryMode("shadow")).toBe("off")
    expect(resolveMemoryMode("true")).toBe("off")
    expect(resolveMemoryMode("on")).toBe("on")
    vi.stubEnv("AI_OFFICE_MEMORY_MODE", "on")
    expect(resolveMemoryMode()).toBe("on")
  })

  it("captureRunContext freezes project memory once when memoryMode is on and leaves it absent when off", async () => {
    const repoDir = path.join(dir, "repo")
    await fsp.mkdir(path.join(repoDir, "ai-office/memory/topics"), { recursive: true })
    await fsp.writeFile(path.join(repoDir, "memory.md"), "PROJECT MEMORY RULES")
    await fsp.writeFile(path.join(repoDir, "ai-office/memory/topics/t1.md"), "TOPIC ONE")
    await fsp.writeFile(
      path.join(repoDir, "ai-office/memory/index.yaml"),
      [
        "- id: t1",
        "  kind: lesson",
        "  summary: topic one",
        "  sourcePath: ai-office/memory/topics/t1.md",
        "  sectionId: t1",
        `  contentHash: ${sha256Lf("TOPIC ONE")}`,
        "  sourceTaskId: t1",
        "  status: accepted",
        "  tags: [db]",
      ].join("\n") + "\n"
    )

    const offCtx = await captureRunContext({
      mode: "off",
      rulesDir: dir,
      projectId: "p1",
      taskId: "t1",
      stages: [{ stage: "implementation", role: "developer" }],
      memoryMode: "off",
      projectRepoRoot: repoDir,
    })
    expect(offCtx.memoryManifest).toBeUndefined()
    expect(offCtx.memoryPromptBlock).toBeUndefined()

    const onCtx = await captureRunContext({
      mode: "off",
      rulesDir: dir,
      projectId: "p1",
      taskId: "t1",
      metadata: { tags: ["db"] },
      stages: [{ stage: "implementation", role: "developer" }],
      memoryMode: "on",
      projectRepoRoot: repoDir,
    })
    expect(onCtx.memoryManifest?.entries.map((e) => e.id)).toEqual(["t1"])
    expect(onCtx.memoryDigest).toMatch(/^[a-f0-9]{64}$/)
    expect(onCtx.memoryPromptBlock).toContain("PROJECT MEMORY RULES")
    expect(onCtx.memoryPromptBlock).toContain("TOPIC ONE")
    const formatted = formatProjectMemoryPromptBlock(onCtx.memoryPromptBlock)
    expect(formatted).toMatch(/^## Project memory\n/)
    expect(formatted).toContain("provided for context")

    await fsp.writeFile(path.join(repoDir, "memory.md"), "MUTATED AFTER FREEZE")
    expect(onCtx.memoryPromptBlock).toContain("PROJECT MEMORY RULES")
    expect(onCtx.memoryPromptBlock).not.toContain("MUTATED AFTER FREEZE")

    const retryCtx = await captureRunContext({
      mode: "off",
      rulesDir: dir,
      projectId: "p1",
      taskId: "t1",
      metadata: { tags: ["db"] },
      stages: [{ stage: "implementation", role: "developer" }],
      previous: onCtx,
      sourceRunId: "r1",
      memoryMode: "on",
      projectRepoRoot: repoDir,
    })
    expect(retryCtx.memoryPromptBlock).toContain("MUTATED AFTER FREEZE")
    expect(retryCtx.memoryDelta).toEqual({ sourceRunId: "r1", added: [], removed: [], changed: [] })
  })
})
