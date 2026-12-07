import { afterEach, beforeEach, describe, expect, it } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { readArtifact, writeArtifactAtomic } from "./artifacts"
import {
  classifyRequiredReceipts, createVerificationReceipt, requiredReceiptsPassed, scriptCheckStatus,
  verifyRegisteredReceipts, writeScriptedVerificationArtifacts, type ReceiptBinding,
} from "./verification-receipts"

let dir: string
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), "receipts-")) })
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }) })
const binding: ReceiptBinding = {
  identity: { projectId: "p", taskId: "t", taskRunId: "tr", agentRunId: "ar", stage: "verification" },
  baseCommit: "a".repeat(40), inputTreeHash: "b".repeat(40), treeHash: "b".repeat(40), scripts: ["lint"], cwd: "/wt/app", allowedFiles: ["app/a.ts"],
}
const make = (result = {}, overrides: Partial<Parameters<typeof createVerificationReceipt>[0]> = {}) => createVerificationReceipt({
  binding, index: 0, npmCli: "/node/npm-cli.js", result: { script: "lint", exitCode: 0, stdout: "", stderr: "", ...result },
  startedAt: "2026-11-30T00:00:00.000Z", endedAt: "2026-11-30T00:00:01.000Z", durationMs: 1000,
  outputTreeHash: binding.treeHash, receiptDir: dir,
  ...overrides,
})

describe("runner verification receipts", () => {
  it("binds command, identity, scope, revisions and evidence without environment values", async () => {
    const receipt = await make()
    expect(receipt).toMatchObject({ schemaVersion: 1, checkId: "required-1", required: true, status: "passed", durationMs: 1000 })
    expect(receipt.argv.slice(-3)).toEqual(["/node/npm-cli.js", "run", "lint"])
    expect(receipt.environment).toEqual([])
    expect((await make({ script: "test:integration" }, { index: 1 })).environment).toEqual([{ name: "DATABASE_URL_TEST", condition: "script-managed" }])
    expect(requiredReceiptsPassed([receipt], binding)).toBe(true)
    expect(classifyRequiredReceipts([receipt], binding.scripts)).toBe("all-clear")
    const registration = await writeArtifactAtomic(dir, "verification-receipts.json", JSON.stringify([receipt]))
    expect(await verifyRegisteredReceipts(dir, registration, [receipt])).toBe(true)
    fs.writeFileSync(path.join(dir, receipt.evidencePath), "edited by CLI")
    expect(await verifyRegisteredReceipts(dir, registration, [receipt])).toBe(false)
  })

  it("rejects missing, duplicate, stale, cross-identity and altered-scope evidence", async () => {
    const receipt = await make()
    expect(requiredReceiptsPassed([], binding)).toBe(false)
    expect(requiredReceiptsPassed([receipt, receipt], binding)).toBe(false)
    for (const changed of [
      { treeHash: "c".repeat(40) }, { treeHash: null }, { inputTreeHash: null }, { baseCommit: null },
      { inputTreeHash: "c".repeat(40) },
      { baseCommit: "d".repeat(40) }, { scripts: ["build"] }, { cwd: "/other" }, { allowedFiles: [] },
      { identity: { ...binding.identity, projectId: "other" } },
      { identity: { ...binding.identity, taskRunId: "other" } },
      { identity: { ...binding.identity, agentRunId: "other" } },
    ]) expect(requiredReceiptsPassed([receipt], { ...binding, ...changed })).toBe(false)
    expect(requiredReceiptsPassed([{ ...receipt, revision: { ...receipt.revision, outputTreeHash: "e".repeat(40) } }], binding)).toBe(false)
  })

  it("accepts tree-modifying scripts in a continuous chain; rejects later tampering and chain breaks", async () => {
    const middle = "c".repeat(40)
    const final = "d".repeat(40)
    const first = await make({}, { outputTreeHash: middle })
    expect(requiredReceiptsPassed([first], { ...binding, treeHash: middle })).toBe(true)
    const second = await make({ script: "build" }, { index: 1, binding: { ...binding, treeHash: middle }, outputTreeHash: final })
    const current = { ...binding, treeHash: final, scripts: ["lint", "build"] }
    expect(requiredReceiptsPassed([first, second], current)).toBe(true)
    expect(requiredReceiptsPassed([first, second], { ...current, treeHash: "e".repeat(40) })).toBe(false)
    for (const inputTreeHash of [binding.treeHash, null]) {
      expect(requiredReceiptsPassed([first, { ...second, revision: { ...second.revision, inputTreeHash } }], current)).toBe(false)
    }
    expect(requiredReceiptsPassed([{ ...first, revision: { ...first.revision, outputTreeHash: null } }, second], current)).toBe(false)
  })

  it.each([
    [{ exitCode: 2 }, "failed", "clear-failure"],
    [{ timedOut: true }, "blocked", "inconclusive"],
    [{ error: "spawn ENOENT", exitCode: -1 }, "blocked", "inconclusive"],
    [{ stderr: 'npm error Missing script: "lint"', exitCode: 1 }, "blocked", "inconclusive"],
    [{ stdout: "Tests  3 passed | 2 skipped (5)" }, "skipped", "inconclusive"],
    [{ stdout: "DATABASE_URL_TEST not set, skipping integration tests" }, "skipped", "inconclusive"],
    [{ stdout: "Integration suite skipped" }, "blocked", "inconclusive"],
    [{ stdout: "# skipped 2" }, "blocked", "inconclusive"],
  ] as const)("classifies %j and cannot pass", async (result, status, classification) => {
    const receipt = await make({ script: "test:integration", ...result })
    expect(receipt.status).toBe(status)
    expect(classifyRequiredReceipts([receipt], [receipt.script])).toBe(classification)
    expect(requiredReceiptsPassed([receipt], binding)).toBe(false)
  })

  it.each(["lint", "build", "test"])("ignores arbitrary skip words in %s output", (script) => {
    expect(scriptCheckStatus({ script, exitCode: 0, stdout: "pending 2 warnings; skipped 1 optional rule; todo 4 cleanup tasks", stderr: "" })).toBe("passed")
  })

  it.each(["lint", "build"])("does not interpret even test summaries in %s output", (script) => {
    expect(scriptCheckStatus({ script, exitCode: 0, stdout: "Tests  3 passed | 2 skipped (5)\nDATABASE_URL_TEST not set", stderr: "" })).toBe("passed")
  })

  it.each([
    ["Tests  3 passed | 2 skipped (5)", "skipped"],
    ["Tests  3 passed | 1 todo (4)", "skipped"],
    ["\x1b[32mTests  3 passed (3)\x1b[39m", "passed"],
    ["Test Files  1 passed (1)", "blocked"],
    ["Tests  3 passed | 2 skipped (3)", "blocked"],
    ["Tests  0 passed (0)", "skipped"],
    ["completed successfully", "blocked"],
    ["DATABASE_URL_TEST not set, skipping integration\nTests  3 passed (3)", "skipped"],
    [JSON.stringify({ numTotalTests: 3, numPassedTests: 3, numFailedTests: 0, numPendingTests: 0, success: true }), "passed"],
    [JSON.stringify({ numTotalTests: 3, numPassedTests: 2, numFailedTests: 0, numPendingTests: 1, success: true }), "skipped"],
    [JSON.stringify({ numTotalTests: 3, numPassedTests: 3, numFailedTests: 0, numPendingTests: 0, success: false }), "failed"],
  ] as const)("uses structured integration results: %s", (stdout, status) => {
    expect(scriptCheckStatus({ script: "test:integration", exitCode: 0, stdout, stderr: "" })).toBe(status)
  })

  it("treats missing script receipts as inconclusive", async () => {
    const receipt = await make()
    expect(classifyRequiredReceipts([receipt], ["lint", "test"])).toBe("inconclusive")
    expect(classifyRequiredReceipts([], [])).toBe("inconclusive")
  })

  it("does not accept a replaced registry even if it contains valid-looking receipts", async () => {
    const receipts = [await make()]
    const registration = await writeArtifactAtomic(dir, "verification-receipts.json", JSON.stringify(receipts))
    fs.writeFileSync(registration.path, JSON.stringify([{ ...receipts[0], status: "failed" }]))
    expect(await verifyRegisteredReceipts(dir, registration, receipts)).toBe(false)
  })

  it("writes real hashes, relative references and bounded code failures in scripted artifacts", async () => {
    const receipt = await make({ exitCode: 1, stderr: `Error: ${"x".repeat(40_000)}` })
    const out = path.join(dir, "out")
    await writeScriptedVerificationArtifacts(out, [receipt], "auditor")
    const report = await readArtifact(out, "test-report.json")
    const handoff = JSON.parse((await readArtifact(out, "handoff.json")).content)
    expect(handoff).toMatchObject({ fromRole: "qa-engineer", toRole: "auditor", artifacts: [{ path: "test-report.json", sha256: report.sha256 }] })
    const parsed = JSON.parse(report.content)
    expect(parsed).toMatchObject({ passed: 0, failed: 1, counterUnit: "scripts", failures: [{ type: "code", script: "lint", exitCode: 1 }] })
    expect(Buffer.byteLength(parsed.failures[0].output)).toBeLessThanOrEqual(16 * 1024)
    expect(scriptCheckStatus({ script: "build", exitCode: 0, stdout: "", stderr: "" })).toBe("passed")
  })
})
