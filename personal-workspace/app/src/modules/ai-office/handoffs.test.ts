import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  REQUIRED_ARTIFACTS,
  persistHandoffVerdict,
  verifyCanonicalHandoffOnDisk,
  verifyHandoff,
  writeCanonicalHandoffManifest,
} from "./handoffs"
import { computeSha256 } from "./artifacts"
import { createFakeStageRunner } from "./adapters/fake"
import { buildCodexArgv } from "./adapters/codex"
import { buildClaudeArgv } from "./adapters/claude"
import { buildAgyArgv } from "./adapters/agy"
import type { StageRunRequest } from "./adapters/types"

vi.mock("./events", () => ({ recordEvent: vi.fn().mockResolvedValue({}) }))
import { recordEvent } from "./events"

const PROMPT_SENTINEL = "SENTINEL_PROMPT_TEXT_42"
let dir: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "ho-"))
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

const ok = { exitCode: 0, timedOut: false, stdoutTail: "" }
const write = (rel: string, c: string) => fs.writeFileSync(path.join(dir, rel), c)
const ref = (p: string, c: string) => ({ path: p, type: "md", sha256: computeSha256(c) })
function good() {
  write("implementation.md", "impl")
  write("changed-files.json", "[]")
  write(
    "handoff.json",
    JSON.stringify({
      fromRole: "dev",
      toRole: "qa",
      claimedChecks: {},
      artifacts: [ref("implementation.md", "impl"), ref("changed-files.json", "[]")],
    })
  )
}
const verify = () => verifyHandoff({ stage: "implementation", outcome: ok, outputDir: dir })

describe("verifyHandoff", () => {
  it("accepts a valid handoff", async () => {
    good()
    expect((await verify()).ok).toBe(true)
  })
  it.each([
    ["exit_nonzero", { ...ok, exitCode: 1 }],
    ["timed_out", { ...ok, timedOut: true }],
  ])("rejects %s", async (reason, outcome) => {
    good()
    const r = await verifyHandoff({ stage: "implementation", outcome, outputDir: dir })
    expect(r).toMatchObject({ ok: false, reason })
  })
  it("rejects when a declared artifact hash does not match file content", async () => {
    good()
    write("implementation.md", "tampered")
    expect(await verify()).toMatchObject({ ok: false, reason: "hash_mismatch" })
  })
  it.each(["../evil.md", "/etc/passwd", "C:\\x.md"])("rejects artifact path %s", async (p) => {
    write("handoff.json", JSON.stringify({ fromRole: "a", toRole: "b", artifacts: [ref(p, "x")] }))
    expect(await verify()).toMatchObject({ ok: false, reason: "path_traversal" })
  })
  it("rejects bad schema, undeclared and missing artifacts", async () => {
    write("handoff.json", "{}")
    expect(await verify()).toMatchObject({ reason: "schema_invalid" })
    write("handoff.json", JSON.stringify({ fromRole: "a", toRole: "b", artifacts: [] }))
    expect(await verify()).toMatchObject({ reason: "artifact_missing" })
    write(
      "handoff.json",
      JSON.stringify({
        fromRole: "a",
        toRole: "b",
        artifacts: [ref("implementation.md", "x"), ref("changed-files.json", "x")],
      })
    )
    expect(await verify()).toMatchObject({ reason: "artifact_missing" })
  })
  it("rejects an oversize artifact without reading it all", async () => {
    good()
    const big = path.join(dir, "implementation.md")
    fs.closeSync(fs.openSync(big, "w"))
    fs.truncateSync(big, 10 * 1024 * 1024 + 1)
    expect(await verify()).toMatchObject({ ok: false, reason: "check_failed" })
  })
  it("never throws when an artifact is a directory", async () => {
    good()
    fs.rmSync(path.join(dir, "implementation.md"))
    fs.mkdirSync(path.join(dir, "implementation.md"))
    expect(await verify()).toMatchObject({ ok: false, reason: "check_failed" })
  })
  it("lists required artifacts per stage", () => {
    expect(REQUIRED_ARTIFACTS.verification).toEqual(["test-report.json"])
    expect(REQUIRED_ARTIFACTS["browser-qa"]).toEqual(["browser-report.json", "browser-qa.md"])
    expect(REQUIRED_ARTIFACTS.git).toEqual([])
    expect(REQUIRED_ARTIFACTS["ui-design"]).toEqual([
      "ux-spec.md",
      "design-spec.md",
      "tokens.json",
      "component-spec.md",
    ])
  })

  it("V2 rejects agent canonical field overrides, legacy version 1, role mismatch, and symlinked artifacts", async () => {
    good()
    const base = {
      fromRole: "developer",
      toRole: "qa-engineer",
      claimedChecks: { passed: 10 },
      artifacts: [ref("implementation.md", "impl"), ref("changed-files.json", "[]")],
    }
    write("handoff.json", JSON.stringify({ ...base, schemaVersion: 1 }))
    expect(
      await verifyHandoff({ stage: "implementation", outcome: ok, outputDir: dir, contractMode: "v2", expectedFromRole: "developer" })
    ).toMatchObject({ ok: false, reason: "canonical_override" })

    write("handoff.json", JSON.stringify({ ...base, identity: { taskId: "forged" } }))
    expect(
      await verifyHandoff({ stage: "implementation", outcome: ok, outputDir: dir, contractMode: "v2", expectedFromRole: "developer" })
    ).toMatchObject({ ok: false, reason: "canonical_override" })

    write("handoff.json", JSON.stringify({ ...base, checks: [{ checkId: "required-1", status: "passed" }] }))
    expect(
      await verifyHandoff({ stage: "implementation", outcome: ok, outputDir: dir, contractMode: "v2", expectedFromRole: "developer" })
    ).toMatchObject({ ok: false, reason: "canonical_override" })

    write("handoff.json", JSON.stringify(base))
    expect(
      await verifyHandoff({ stage: "implementation", outcome: ok, outputDir: dir, contractMode: "v2", expectedFromRole: "auditor" })
    ).toMatchObject({ ok: false, reason: "identity_mismatch" })

    expect(
      await verifyHandoff({ stage: "implementation", outcome: ok, outputDir: dir, contractMode: "v2", expectedFromRole: "developer" })
    ).toMatchObject({ ok: true, schemaVersion: 2, legacy: false, verification: "platform-canonical" })

    const outside = path.join(dir, "..", "outside-symlink-target.md")
    fs.writeFileSync(outside, "impl")
    try {
      fs.rmSync(path.join(dir, "implementation.md"))
      fs.symlinkSync(outside, path.join(dir, "implementation.md"))
      expect(
        await verifyHandoff({ stage: "implementation", outcome: ok, outputDir: dir, contractMode: "v2", expectedFromRole: "developer" })
      ).toMatchObject({ ok: false, reason: "path_traversal" })
    } finally {
      fs.rmSync(outside, { force: true })
    }
  })

  it("writes and verifies canonical V2 manifest on disk and rejects tampering", async () => {
    good()
    const runDir = path.join(dir, "run")
    fs.mkdirSync(runDir, { recursive: true })
    const hash = "a".repeat(64)
    const commit = "1".repeat(40)
    const written = await writeCanonicalHandoffManifest(runDir, {
      identity: {
        projectId: "p1",
        taskId: "t1",
        taskRunId: "tr1",
        agentRunId: "ar1",
        fromStage: "implementation",
        toStage: "verification",
        fromRole: "developer",
        toRole: "qa-engineer",
      },
      objective: "TASK-1: Test",
      acceptanceCriteria: ["npm test"],
      references: { planId: "plan1", requestId: "req1" },
      baseCommit: commit,
      inputTreeHash: commit,
      outputTreeHash: commit,
      branch: "ai-office/TASK-1",
      allowedFiles: ["src/a.ts"],
      dependencies: [],
      rules: [{ id: "core", version: 1, sha256: hash }],
      resolverVersion: "1",
      indexDigest: hash,
      policyDigest: hash,
      receipts: [],
      receiptsVerified: false,
      artifacts: [ref("implementation.md", "impl"), ref("changed-files.json", "[]")],
      agentSupply: { claimedChecks: { testPassCount: 99 } },
    })
    expect(written.ok).toBe(true)
    if (!written.ok) return
    expect(written.manifest.checksTrust).toBe("agent-reported/unverified")

    const diskOk = await verifyCanonicalHandoffOnDisk({
      manifestDir: runDir,
      expectedManifestSha256: written.sha256,
      outputDir: dir,
      expected: { taskId: "t1", taskRunId: "tr1", fromStage: "implementation", baseCommit: commit, outputTreeHash: commit },
    })
    expect(diskOk.ok).toBe(true)

    const diskWrongHash = await verifyCanonicalHandoffOnDisk({
      manifestDir: runDir,
      expectedManifestSha256: "f".repeat(64),
      outputDir: dir,
    })
    expect(diskWrongHash).toMatchObject({ ok: false, reason: "hash_mismatch" })

    write("implementation.md", "tampered")
    const diskTamperedArtifact = await verifyCanonicalHandoffOnDisk({
      manifestDir: runDir,
      expectedManifestSha256: written.sha256,
      outputDir: dir,
    })
    expect(diskTamperedArtifact).toMatchObject({ ok: false, reason: "hash_mismatch" })
  })
})

function fakeTx(create: ReturnType<typeof vi.fn>) {
  return {
    aiOfficeTask: { findUniqueOrThrow: vi.fn().mockResolvedValue({ projectId: "p" }) },
    aiOfficeHandoff: { create },
  } as never
}

describe("persistHandoffVerdict", () => {
  it("writes accepted handoff and events", async () => {
    good()
    const verdict = await verify()
    const create = vi.fn().mockResolvedValue({ id: "h1" })
    const id = await persistHandoffVerdict(fakeTx(create), {
      taskId: "t",
      fromRunId: "r",
      verdict,
      fromStage: "implementation",
      toStage: "verification",
    })
    expect(id).toBe("h1")
    expect(create.mock.calls[0][0].data.status).toBe("accepted")
    expect(create.mock.calls[0][0].data.claimedChecks).toMatchObject({
      schemaVersion: 1,
      verification: "unknown/unverified",
    })
    expect(vi.mocked(recordEvent).mock.calls.slice(-2).map((c) => c[1].type)).toEqual([
      "handoff.created",
      "handoff.accepted",
    ])
    expect(vi.mocked(recordEvent).mock.calls.at(-1)![1].payload).toMatchObject({
      schemaVersion: 1,
      verification: "unknown/unverified",
    })
  })
  it("writes rejected handoff with reason", async () => {
    const create = vi.fn().mockResolvedValue({ id: "h2" })
    await persistHandoffVerdict(fakeTx(create), {
      taskId: "t",
      fromRunId: "r",
      verdict: { ok: false, reason: "hash_mismatch", detail: "x" },
      fromStage: "a",
      toStage: "b",
    })
    expect(create.mock.calls[0][0].data.status).toBe("rejected")
    expect(vi.mocked(recordEvent).mock.calls.at(-1)![1]).toMatchObject({
      type: "handoff.rejected",
      payload: { reason: "hash_mismatch" },
    })
  })
})

const req = (): StageRunRequest => ({
  taskId: "t",
  taskRunId: "tr",
  agentRunId: "ar",
  stage: "implementation",
  role: "dev",
  cli: "codex",
  model: "m",
  effort: "high",
  cwd: path.join(dir, "wt"),
  promptFile: path.join(dir, "p.md"),
  outputDir: path.join(dir, "out"),
  timeoutMs: 1000,
  signal: new AbortController().signal,
})

describe("argv builders and runners", () => {
  it.each([
    ["claude", buildClaudeArgv],
    ["agy", buildAgyArgv],
    ["codex", buildCodexArgv],
  ] as const)("%s argv never contains prompt text", (_n, build) => {
    fs.writeFileSync(path.join(dir, "p.md"), PROMPT_SENTINEL)
    expect(build(req()).join(" ")).not.toContain(PROMPT_SENTINEL)
  })
  it("codex argv uses pinned flags and stdin dash", () => {
    const a = buildCodexArgv(req())
    expect(a.slice(0, 3)).toEqual(["codex", "exec", "--json"])
    expect(a).toContain("--dangerously-bypass-approvals-and-sandbox")
    expect(a.at(-1)).toBe("-")
    const plan = buildCodexArgv({ ...req(), stage: "planning" })
    expect(plan).toContain("workspace-write")
    expect(plan).not.toContain("--dangerously-bypass-approvals-and-sandbox")
  })
  it("claude argv: execution stages get full access and the context dir; planning stays on acceptEdits", () => {
    const exec = buildClaudeArgv({ ...req(), contextDir: path.join(dir, "ctx") })
    expect(exec).toContain("--dangerously-skip-permissions")
    expect(exec).not.toContain("acceptEdits")
    expect(exec.filter((a, i) => exec[i - 1] === "--add-dir")).toEqual([path.join(dir, "out"), path.join(dir, "ctx")])
    const plan = buildClaudeArgv({ ...req(), stage: "planning" })
    expect(plan).toContain("acceptEdits")
    expect(plan).not.toContain("--dangerously-skip-permissions")
  })
  it("claude argv contains --effort high as adjacent items when req() is used, with --model still present", () => {
    const a = buildClaudeArgv(req())
    const idx = a.indexOf("--effort")
    expect(idx).toBeGreaterThanOrEqual(0)
    expect(a.slice(idx, idx + 2)).toEqual(["--effort", "high"])
    expect(a).toContain("--model")
  })
  it("claude argv contains no --effort when effort is undefined", () => {
    const a = buildClaudeArgv({ ...req(), effort: undefined })
    expect(a).not.toContain("--effort")
  })
  it("agy argv never contains --effort (effort lives in the model id)", () => {
    expect(buildAgyArgv(req())).not.toContain("--effort")
  })
  it("fake runner writes files and handoff.json into outputDir", async () => {
    const runner = createFakeStageRunner({
      implementation: [{ exitCode: 0, writeFiles: { "a.md": "x" }, handoff: { z: 1 } }],
    })
    const out = await runner(req())
    expect(out.exitCode).toBe(0)
    expect(fs.existsSync(path.join(dir, "out", "a.md"))).toBe(true)
    expect(fs.existsSync(path.join(dir, "out", "handoff.json"))).toBe(true)
  })
})
