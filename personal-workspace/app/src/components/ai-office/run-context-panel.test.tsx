import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { RunContextPanel, type RunContextPanelView } from "./run-context-panel"
import { dictionaries } from "@/lib/i18n"

const vi = dictionaries.vi.aiOffice.taskDetail.runContext
const en = dictionaries.en.aiOffice.taskDetail.runContext

function base(over: Partial<RunContextPanelView> = {}): RunContextPanelView {
  return {
    run: {
      legacy: false, verification: "hash-verified", delivery: "selected", schemaVersion: 2, mode: "on",
      baseCommit: "abc123", inputTreeHash: "tree456", resolverVersion: "r1", indexDigest: "idx789",
      rules: { selected: [{ id: "core.role", version: 1, sha256: "deadbeef", source: "rules/core.md", layer: "core", required: true, selectionReason: "always" }], total: 1, truncated: false, stages: {} },
      memory: { mode: "on", sourceCommit: "memcommit", digest: "memdigest", entries: [{ id: "mem-1", version: 2, sha256: "memhash", status: "accepted", selectionReason: "project match" }], total: 1, truncated: false },
      permission: { allowedFiles: ["src/a.ts"], totalFiles: 1, enforcementMode: "prompt-only", reason: "no pre-action block" },
      contextEstimate: { estimated: true, rulesTokens: 321 }, diagnostics: [],
    },
    permissions: { verification: "platform-actions", stages: {} },
    outcomes: {
      taskState: "COMPLETED", implementation: { status: "completed" },
      verification: { status: "passed", counts: { passed: 2, failed: 0, skipped: 0, blocked: 0 } },
      integration: { status: "integrated", sha: "sha1" }, deployment: { status: "deployed", releaseId: "r" },
    },
    artifactLinks: [{ id: "a1", name: "verification-receipts.json", type: "json", sha256: "arthash", kind: "receipts", taskRunId: "t", agentRunId: "g" }],
    ...over,
  }
}

describe("RunContextPanel", () => {
  it("renders manifest ids, hash, reasons, context size, enforcement and artifacts", () => {
    const html = renderToString(<RunContextPanel view={base()} text={vi} />)
    for (const s of ["core.role", "deadbeef", "always", "321", "prompt-only", "memcommit", "memdigest", "mem-1", "verification-receipts.json", "idx789", "tree456"]) {
      expect(html).toContain(s)
    }
    expect(html).toContain(vi.manifestNote)
    expect(html.replace(vi.manifestNote, "")).not.toMatch(/loaded|đã đọc/i)
  })

  it("COMPLETED with failed push or deploy does not read as released", () => {
    const html = renderToString(
      <RunContextPanel
        view={base({ outcomes: { ...base().outcomes, integration: { status: "failed", reason: "push rejected" }, deployment: { status: "failed", reason: "deploy error" } } })}
        text={vi}
      />
    )
    expect(html).toContain("COMPLETED")
    expect(html).toContain(vi.notReleased)
    expect(html).not.toContain(vi.released)
    expect(html).toContain("push rejected")
    expect(html).toContain("deploy error")
  })

  it("only claims release when integrated and deployed", () => {
    expect(renderToString(<RunContextPanel view={base()} text={en} />)).toContain(en.released)
  })

  it("distinguishes incomplete (skipped/blocked) and legacy unknown from passed", () => {
    const html = renderToString(
      <RunContextPanel
        view={base({ outcomes: { ...base().outcomes, verification: { status: "incomplete", counts: { passed: 1, failed: 0, skipped: 1, blocked: 1 } }, integration: { status: "unknown/unverified" } } })}
        text={vi}
      />
    )
    expect(html).toContain(vi.st_incomplete)
    expect(html).toContain(vi.st_unknown)
    const ver = html.split('data-outcome="verification"')[1].split('data-outcome="integration"')[0]
    expect(ver).not.toContain(">Đạt<")
  })

  it("marks legacy runs unverified and shows no memory", () => {
    const legacy = base().run
    const html = renderToString(
      <RunContextPanel view={base({ run: { ...legacy, legacy: true, verification: "unknown/unverified", delivery: "unknown", memory: null, rules: { selected: [], total: 0, truncated: false, stages: {} } } })} text={vi} />
    )
    expect(html).toContain(vi.legacyRun)
    expect(html).toContain(vi.verifUnknown)
    expect(html).toContain(vi.noMemory)
  })

  it("is accessible and responsive by markup: native details, labelled region, wrapping", () => {
    const html = renderToString(<RunContextPanel view={base()} text={vi} />)
    expect(html).toContain("<details")
    expect(html).toContain("<summary")
    expect(html).toContain(`aria-label="${vi.title}"`)
    expect(html).toContain("focus-visible:outline-2")
    expect(html).toContain("break-all")
    expect(html).not.toMatch(/overflow-x-(scroll|auto)/)
  })

  it("renders a loading state when view is null", () => {
    expect(renderToString(<RunContextPanel view={null} text={vi} />)).toContain(vi.loading)
  })
})
