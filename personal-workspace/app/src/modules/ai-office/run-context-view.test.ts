import { describe, expect, it } from "vitest"
import {
  RUN_CONTEXT_VIEW_LIMITS,
  buildArtifactLinks,
  buildMemoryView,
  buildOutcomeView,
  buildPermissionView,
  buildRulesCatalogueView,
  buildRunContextView,
  stripNestedText,
  summarizeReceipts,
} from "./run-context-view"

const SHA = "a".repeat(64)
const LEAK = "SECRET-RULE-BODY-DO-NOT-LEAK"
const MEM_LEAK = "SECRET-MEMORY-BODY-DO-NOT-LEAK"

function sampleContext() {
  return {
    schemaVersion: 2,
    verification: "hash-verified",
    delivery: "selected",
    mode: "on",
    projectId: "p-1",
    taskId: "t-1",
    baseCommit: "b".repeat(40),
    inputTreeHash: "c".repeat(40),
    resolverVersion: "2.0.0",
    indexDigest: SHA,
    catalogue: { entries: [{ id: "x", text: LEAK }] },
    projectRule: { text: LEAK },
    stages: {
      implementation: {
        status: "ok",
        policyDigest: SHA,
        snapshotText: LEAK,
        selected: [{ id: "core", version: 1, sha256: SHA, source: "core.md", layer: "core", required: true, selectionReason: "always", estimatedTokens: 10, text: LEAK }],
      },
    },
    ruleManifest: [
      { id: "core", version: 1, sha256: SHA, source: "core.md", layer: "core", required: true, selectionReason: "always", estimatedTokens: 10, text: LEAK },
    ],
    permissionSnapshot: { allowedFiles: ["src/a.ts"], enforcementMode: "prompt-only", reason: "r" },
    selectionDiagnostics: ["shadow: something"],
    contextEstimate: { estimated: true, estimateMethod: "chars_div_4_ceil", rulesTokens: 10 },
    memoryMode: "on",
    memoryManifest: { projectId: "p-1", sourceCommit: "d".repeat(40), indexDigest: SHA, entries: [{ id: "m1", version: 1, sha256: SHA, status: "accepted", selectionReason: "tag", text: MEM_LEAK }] },
    memoryDigest: SHA,
    memoryPromptBlock: MEM_LEAK,
  }
}

describe("buildRunContextView", () => {
  it("returns an unknown/unverified legacy view for missing or malformed context", () => {
    for (const input of [undefined, null, "x", 3, []]) {
      const view = buildRunContextView(input)
      expect(view.legacy).toBe(true)
      expect(view.verification).toBe("unknown/unverified")
      expect(view.rules.selected).toEqual([])
    }
  })

  it("never leaks nested rule or memory text", () => {
    const json = JSON.stringify(buildRunContextView(sampleContext()))
    expect(json).not.toContain(LEAK)
    expect(json).not.toContain(MEM_LEAK)
    expect(json).not.toContain("promptBlock")
    expect(json).not.toContain("catalogue")
  })

  it("keeps ids, hashes, selection reasons and distinguishes selected from provided", () => {
    const view = buildRunContextView(sampleContext())
    expect(view.legacy).toBe(false)
    expect(view.delivery).toBe("selected")
    expect(view.verification).toBe("hash-verified")
    expect(view.rules.selected[0]).toMatchObject({ id: "core", version: 1, sha256: SHA, source: "core.md", selectionReason: "always", required: true })
    expect(view.memory?.digest).toBe(SHA)
    expect(view.memory?.entries[0]).toMatchObject({ id: "m1", status: "accepted" })
    expect(view.permission.enforcementMode).toBe("prompt-only")
  })

  it("marks unverified contexts as unverified", () => {
    const view = buildRunContextView({ ...sampleContext(), verification: "unverified", schemaVersion: 1 })
    expect(view.verification).toBe("unverified")
  })

  it("caps rule, memory, file and diagnostic counts and string length", () => {
    const ctx = sampleContext() as Record<string, unknown>
    ctx.ruleManifest = Array.from({ length: 500 }, (_, i) => ({ id: `r${i}`, version: 1, sha256: SHA, source: "s", layer: "core", required: false, selectionReason: "x".repeat(5000) }))
    ctx.permissionSnapshot = { allowedFiles: Array.from({ length: 900 }, (_, i) => `f${i}`), enforcementMode: "prompt-only", reason: "r" }
    ctx.selectionDiagnostics = Array.from({ length: 300 }, () => "d".repeat(5000))
    ctx.memoryManifest = { projectId: "p-1", sourceCommit: "d".repeat(40), indexDigest: SHA, entries: Array.from({ length: 400 }, (_, i) => ({ id: `m${i}`, version: 1, sha256: SHA, status: "accepted", selectionReason: "t" })) }
    const view = buildRunContextView(ctx)
    expect(view.rules.selected.length).toBe(RUN_CONTEXT_VIEW_LIMITS.rules)
    expect(view.rules.total).toBe(500)
    expect(view.rules.truncated).toBe(true)
    expect(view.rules.selected[0].selectionReason.length).toBeLessThanOrEqual(RUN_CONTEXT_VIEW_LIMITS.string)
    expect(view.permission.allowedFiles.length).toBe(RUN_CONTEXT_VIEW_LIMITS.files)
    expect(view.diagnostics.length).toBe(RUN_CONTEXT_VIEW_LIMITS.diagnostics)
    expect(view.memory?.entries.length).toBe(RUN_CONTEXT_VIEW_LIMITS.memory)
  })
})

describe("stripNestedText", () => {
  it("removes text-like and raw candidate keys recursively and caps depth", () => {
    const out = stripNestedText({
      a: { text: "x", b: [{ snapshotText: "y", keep: 1, rawCandidate: "z", candidate: { body: "q" }, memoryPromptBlock: "w" }] },
      keep: "ok",
    }) as Record<string, unknown>
    expect(JSON.stringify(out)).toBe('{"a":{"b":[{"keep":1}]},"keep":"ok"}')
    let deep: Record<string, unknown> = { v: 1 }
    for (let i = 0; i < 40; i++) deep = { n: deep }
    expect(JSON.stringify(stripNestedText(deep)).length).toBeLessThan(400)
  })

  it("survives cycles", () => {
    const a: Record<string, unknown> = { k: 1 }
    a.self = a
    expect(() => stripNestedText(a)).not.toThrow()
  })
})

describe("buildPermissionView", () => {
  it("marks missing snapshots legacy-unverified", () => {
    expect(buildPermissionView(undefined, undefined)).toEqual({ verification: "legacy-unverified", stages: {} })
  })

  it("exposes requested/effective and per-capability enforcement without leaking actor ids or action digests", () => {
    const view = buildPermissionView({
      implementation: {
        schemaVersion: 1,
        identity: { projectId: "p-1", taskId: "t-1", actorId: "user-secret", stage: "implementation", role: "developer" },
        requested: ["fs.write"], effective: [],
        capabilities: { "fs.write": { requested: true, effective: false, enforcementMode: "prompt-only", reason: "intersection-denied" } },
        policyDigest: SHA, grantRefs: ["g1"], expiresAt: null, actionDigest: "ad", hostMode: true,
      },
    }, "platform-actions")
    expect(view.verification).toBe("platform-actions")
    expect(view.stages.implementation.capabilities["fs.write"]).toEqual({ requested: true, effective: false, enforcementMode: "prompt-only", reason: "intersection-denied" })
    expect(view.stages.implementation.grantRefs).toEqual(["g1"])
    expect(JSON.stringify(view)).not.toContain("user-secret")
  })
})

describe("summarizeReceipts", () => {
  const r = (status: string, extra = {}) => ({ checkId: "c", script: "test", status, exitCode: status === "passed" ? 0 : null, timedOut: false, required: true, evidenceHash: SHA, durationMs: 5, output: LEAK, ...extra })
  it("keeps skipped distinct from passed and drops output", () => {
    const s = summarizeReceipts([r("passed"), r("skipped"), r("failed"), r("blocked")])
    expect(s.counts).toEqual({ passed: 1, failed: 1, skipped: 1, blocked: 1 })
    expect(s.status).toBe("failed")
    expect(JSON.stringify(s)).not.toContain(LEAK)
    expect(summarizeReceipts([r("passed"), r("skipped")]).status).toBe("incomplete")
    expect(summarizeReceipts([r("passed")]).status).toBe("passed")
  })
  it("treats prototype names as failed, not as counters", () => {
    const s = summarizeReceipts([r("toString")])
    expect(s.counts).toEqual({ passed: 0, failed: 1, skipped: 0, blocked: 0 })
  })
  it("is unknown/unverified without receipts", () => {
    expect(summarizeReceipts(undefined).status).toBe("unknown/unverified")
    expect(summarizeReceipts([]).status).toBe("unknown/unverified")
  })
})

describe("buildOutcomeView", () => {
  const ev = (type: string, payload: Record<string, unknown> = {}, id = 1) => ({ id, type, payload, createdAt: new Date("2026-01-01") })

  it("keeps COMPLETED task state and reports unknown for legacy tasks", () => {
    const out = buildOutcomeView({ taskState: "COMPLETED", events: [], releases: [] })
    expect(out.taskState).toBe("COMPLETED")
    expect(out.verification.status).toBe("unknown/unverified")
    expect(out.integration.status).toBe("unknown/unverified")
    expect(out.deployment.status).toBe("none")
  })

  it("shows integration failed when completed task failed to push", () => {
    const out = buildOutcomeView({
      taskState: "COMPLETED",
      events: [ev("task.integrated", { branch: "main", merged: true, pushed: false, pushError: "denied token=abc123456789012345678901234567890" }, 5)],
      releases: [],
    })
    expect(out.taskState).toBe("COMPLETED")
    expect(out.integration.status).toBe("failed")
    expect(out.integration.reason ?? "").not.toContain("abc123456789012345678901234567890")
  })

  it("treats integrated without pushed:true as failed", () => {
    const out = buildOutcomeView({ taskState: "COMPLETED", events: [ev("task.integrated", { merged: true })], releases: [] })
    expect(out.integration.status).toBe("failed")
  })

  it("integration_failed event, later integrated wins", () => {
    const failed = buildOutcomeView({ taskState: "COMPLETED", events: [ev("task.integration_failed", { reason: "conflict" }, 1)], releases: [] })
    expect(failed.integration.status).toBe("failed")
    const fixed = buildOutcomeView({ taskState: "COMPLETED", events: [ev("task.integration_failed", {}, 1), ev("task.integrated", { pushed: true, sha: "s" }, 2)], releases: [] })
    expect(fixed.integration.status).toBe("integrated")
  })

  it("derives deployment from releases and does not mix it with integration", () => {
    const out = buildOutcomeView({ taskState: "COMPLETED", events: [ev("task.integrated", { pushed: true })], releases: [{ id: "r1", state: "FAILED", target: "prod", sha: "s", createdAt: new Date(1) }] })
    expect(out.integration.status).toBe("integrated")
    expect(out.deployment.status).toBe("failed")
    expect(out.deployment.releaseId).toBe("r1")
  })

  it("uses receipt summary for verification and never promotes skipped to passed", () => {
    const out = buildOutcomeView({ taskState: "COMPLETED", events: [], releases: [], receipts: summarizeReceipts([{ checkId: "c", script: "t", status: "skipped", exitCode: null, timedOut: false, required: true, evidenceHash: SHA, durationMs: 1 }]) })
    expect(out.verification.status).toBe("incomplete")
  })
})

describe("buildArtifactLinks", () => {
  it("links only artifacts produced by runs of this task and hides absolute paths", () => {
    const links = buildArtifactLinks(
      [
        { id: "a1", path: "/data/artifacts/t/run1/receipts/verification-receipts.json", type: "application/json", sha256: SHA, producedByRunId: "ar-1" },
        { id: "a2", path: "/data/artifacts/other/check-1.json", type: "application/json", sha256: SHA, producedByRunId: "ar-other" },
        { id: "a3", path: "/data/artifacts/t/run1/rules-manifest.json", type: "application/json", sha256: SHA, producedByRunId: null },
      ],
      [{ id: "tr-1", agentRuns: [{ id: "ar-1" }] }]
    )
    expect(links.map((l) => l.id)).toEqual(["a1"])
    expect(links[0]).toMatchObject({ kind: "receipts", taskRunId: "tr-1", agentRunId: "ar-1", name: "verification-receipts.json" })
    expect(JSON.stringify(links)).not.toContain("/data/")
  })
})

describe("buildArtifactLinks windows paths", () => {
  it("uses the file name for backslash paths", () => {
    const links = buildArtifactLinks(
      [{ id: "a", path: "C:\\data\\x\\verification-receipts.json", type: "application/json", sha256: SHA, producedByRunId: "ar-1" }],
      [{ id: "tr-1", agentRuns: [{ id: "ar-1" }] }]
    )
    expect(links[0].name).toBe("verification-receipts.json")
    expect(links[0].kind).toBe("receipts")
  })
})

describe("buildRulesCatalogueView", () => {
  it("drops content, truncates summaries and caps entries", () => {
    const listed = Array.from({ length: 700 }, (_, i) => ({ file: `f${i}.md`, sha256: SHA, roles: ["*"], id: `r${i}`, version: 1, layer: "core" as const, summary: "s".repeat(2000), required: true, content: LEAK }))
    const view = buildRulesCatalogueView(listed)
    expect(view.entries.length).toBe(RUN_CONTEXT_VIEW_LIMITS.catalogue)
    expect(view.total).toBe(700)
    expect(view.truncated).toBe(true)
    expect(JSON.stringify(view)).not.toContain(LEAK)
    expect(view.entries[0].summary!.length).toBeLessThanOrEqual(RUN_CONTEXT_VIEW_LIMITS.string)
  })
})

describe("buildMemoryView", () => {
  it("memory view never contains entry text", () => {
    const ctx = { ...sampleContext(), delivery: "provided" }
    const view = buildMemoryView(ctx, "p-1")
    expect(JSON.stringify(view)).not.toContain(MEM_LEAK)
    expect(view?.entries[0]).toEqual({ id: "m1", version: 1, status: "accepted", selectionReason: "tag", state: "provided" })
    expect(view?.digest).toBe(SHA)
  })
  it("legacy run without memoryManifest yields state unverified, not provided", () => {
    const { verification: _v, ...unverified } = { ...sampleContext(), delivery: "provided" }
    void _v
    expect(buildMemoryView(unverified, "p-1")?.entries.every((e) => e.state === "unverified")).toBe(true)
    const { memoryManifest: _m, ...noManifest } = sampleContext()
    void _m
    expect(buildMemoryView(noManifest, "p-1")).toBeUndefined()
    expect(buildMemoryView({ mode: "on" }, "p-1")).toBeUndefined()
  })
  it("entries capped at 50 with truncated true", () => {
    const ctx = sampleContext()
    ctx.memoryManifest.entries = Array.from({ length: 80 }, (_, i) => ({ id: `m${i}`, version: 1, sha256: SHA, status: "accepted", selectionReason: "t", text: MEM_LEAK }))
    const view = buildMemoryView(ctx, "p-1")
    expect(view?.entries).toHaveLength(50)
    expect(view?.truncated).toBe(true)
  })
  it("task from another project returns no memory data", () => {
    expect(buildMemoryView(sampleContext(), "p-2")).toBeUndefined()
  })
})
