import { describe, expect, it } from "vitest"
import { summarizePolicySnapshot } from "@/modules/ai-office/policy"
import { listRuleFiles } from "./policy"
import path from "node:path"
import os from "node:os"
import fs from "node:fs/promises"

describe("Policy Snapshot Summary and Rule Files", () => {
  it("summarizePolicySnapshot strips text but preserves source, sha256 and layer", () => {
    const fullSnapshot = {
      sha256: "policy-sha-12345",
      layers: [
        {
          layer: "global",
          source: "global.md",
          sha256: "sha-global-111",
          text: "# Massive global rules text that should not leak in summary",
        },
        {
          layer: "role",
          source: "coding.md",
          sha256: "sha-coding-222",
          text: "# Massive coding rules text that should not leak in summary",
        },
      ],
    }

    const summary = summarizePolicySnapshot(fullSnapshot) as typeof fullSnapshot

    expect(summary.sha256).toBe("policy-sha-12345")
    expect(summary.layers).toHaveLength(2)
    expect(summary.layers[0].source).toBe("global.md")
    expect(summary.layers[0].sha256).toBe("sha-global-111")
    expect(summary.layers[0].layer).toBe("global")
    // text must be stripped in summary
    expect("text" in summary.layers[0]).toBe(false)
    expect("text" in summary.layers[1]).toBe(false)
  })

  it("summarizePolicySnapshot handles null, undefined, and non-object inputs safely", () => {
    expect(summarizePolicySnapshot(null)).toBeNull()
    expect(summarizePolicySnapshot(undefined)).toBeUndefined()
    expect(summarizePolicySnapshot("not-an-object")).toBe("not-an-object")
  })

  it("listRuleFiles includes content only when requested via options", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "rules-test-"))
    try {
      for (const name of ["global", "architecture", "coding", "testing", "security", "deployment", "browser-qa"]) {
        await fs.writeFile(path.join(dir, `${name}.md`), `# ${name} rule content`)
      }

      const filesWithoutContent = await listRuleFiles(dir)
      expect(filesWithoutContent).toHaveLength(7)
      expect(filesWithoutContent[0].content).toBeUndefined()

      const filesWithContent = await listRuleFiles(dir, { includeContent: true })
      expect(filesWithContent).toHaveLength(7)
      expect(filesWithContent[0].content).toBe("# global rule content")
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it("summarizePolicySnapshot recursively strips text and snapshotText from nested structures", () => {
    const v2Snapshot = {
      schemaVersion: 2,
      sha256: "policy-sha-v2",
      indexDigest: "index-sha-v2",
      snapshotText: "FULL SNAPSHOT SECRET TEXT",
      layers: [
        {
          layer: "global",
          source: "global.md",
          sha256: "sha-global",
          id: "core",
          version: 1,
          selectionReason: "always_core",
          text: "# Global rule text",
        },
      ],
      ruleManifest: [
        {
          id: "core",
          version: 1,
          layer: "core",
          source: "global.md",
          sha256: "sha-global",
          required: true,
          selectionReason: "always_core",
          estimatedTokens: 10,
          text: "# Global rule text",
        },
      ],
      nestedContext: {
        memoryManifest: {
          entries: [{ id: "m1", sha256: "abc", text: "memory secret" }],
        },
      },
    }

    const summary = summarizePolicySnapshot(v2Snapshot) as Record<string, unknown>
    expect("snapshotText" in summary).toBe(false)
    const layers = summary.layers as Array<Record<string, unknown>>
    expect("text" in layers[0]).toBe(false)
    expect(layers[0].selectionReason).toBe("always_core")
    const manifest = summary.ruleManifest as Array<Record<string, unknown>>
    expect(manifest).toHaveLength(1)
    expect("text" in manifest[0]).toBe(false)
    expect(manifest[0].id).toBe("core")
    const nested = summary.nestedContext as {
      memoryManifest: { entries: Array<Record<string, unknown>> }
    }
    expect("text" in nested.memoryManifest.entries[0]).toBe(false)
    expect(nested.memoryManifest.entries[0].id).toBe("m1")
  })

  it("listRuleFiles reads index.yaml catalogue without leaking other projects", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "rules-cat-"))
    try {
      await fs.mkdir(path.join(dir, "syntax"))
      await fs.mkdir(path.join(dir, "projects"))
      await fs.writeFile(path.join(dir, "global.md"), "# core")
      await fs.writeFile(path.join(dir, "testing.md"), "# testing")
      await fs.writeFile(path.join(dir, "syntax/typescript.md"), "# ts")
      await fs.writeFile(path.join(dir, "projects/acme.md"), "# acme secret")
      await fs.writeFile(path.join(dir, "projects/other.md"), "# other project secret")
      await fs.writeFile(
        path.join(dir, "index.yaml"),
        `
version: 1
rules:
  - id: core
    version: 1
    path: global.md
    summary: Core
    layer: core
    priority: 100
    always: true
  - id: testing
    version: 1
    path: testing.md
    summary: Testing
    layer: test
    priority: 85
  - id: syntax-typescript
    version: 1
    path: syntax/typescript.md
    summary: TS
    layer: syntax
    priority: 62
  - id: custom-other-project
    version: 1
    path: projects/other.md
    summary: Other project
    layer: project
    priority: 10
`
      )

      const withoutProject = await listRuleFiles(dir)
      expect(withoutProject.map((f) => f.file)).toEqual([
        "global.md",
        "testing.md",
        "syntax/typescript.md",
      ])
      expect(
        withoutProject.find((f) => f.file === "testing.md")?.roles
      ).toContain("release-reviewer")

      const withProject = await listRuleFiles(dir, {
        projectKey: "acme",
        includeContent: true,
      })
      expect(withProject.map((f) => f.file)).toEqual([
        "global.md",
        "testing.md",
        "syntax/typescript.md",
        "projects/acme.md",
      ])
      expect(
        withProject.some((f) => f.file === "projects/other.md")
      ).toBe(false)

      await expect(
        listRuleFiles(dir, { projectKey: "../other" })
      ).rejects.toThrow(/Invalid project key/)
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })
})

describe("summarizePolicySnapshot with run context", () => {
  it("replaces runContext and permissionSnapshots with bounded views without nested text", () => {
    const LEAK = "NESTED-LEAK"
    const summary = summarizePolicySnapshot({
      sha256: "x",
      layers: [],
      nested: { deep: [{ text: LEAK, keep: 1, memoryPromptBlock: LEAK, rawCandidate: LEAK }] },
      runContext: {
        schemaVersion: 2, verification: "hash-verified", mode: "on", projectId: "p",
        catalogue: { entries: [{ text: LEAK }] }, memoryPromptBlock: LEAK,
        ruleManifest: [{ id: "core", version: 1, sha256: "s", source: "core.md", selectionReason: "r", text: LEAK }],
      },
      permissionsVerification: "platform-actions",
      permissionSnapshots: { implementation: { requested: ["fs.write"], effective: [], capabilities: {}, grantRefs: [], identity: { role: "developer", actorId: "secret-actor" } } },
    }) as { nested: { deep: { keep: number }[] }; runContext: { rules: { selected: { id: string }[] } }; permissionSnapshots: { verification: string } }
    expect(JSON.stringify(summary)).not.toContain(LEAK)
    expect(JSON.stringify(summary)).not.toContain("secret-actor")
    expect(summary.nested.deep[0].keep).toBe(1)
    expect(summary.runContext.rules.selected[0].id).toBe("core")
    expect(summary.permissionSnapshots.verification).toBe("platform-actions")
  })
})
