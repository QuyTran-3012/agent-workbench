import { computeSha256, readArtifact, writeArtifactAtomic } from "./artifacts"
import { formatVerificationOutput, type ScriptCheckResult } from "./verification-output"

export interface ReceiptIdentity {
  projectId: string
  taskId: string
  taskRunId: string
  agentRunId: string
  stage: string
}

export interface ReceiptBinding {
  identity: ReceiptIdentity
  baseCommit: string | null
  /** Tree at the start of this verification stage; treeHash is the current tree. */
  inputTreeHash: string | null
  treeHash: string | null
  scripts: readonly string[]
  cwd: string
  allowedFiles: readonly string[]
}

export interface VerificationReceipt {
  schemaVersion: 1
  checkId: string
  identity: ReceiptIdentity
  revision: { baseCommit: string | null; inputTreeHash: string | null; outputTreeHash: string | null }
  script: string
  argv: string[]
  cwd: string
  allowedFiles: string[]
  environment: { name: string; condition: "script-managed" }[]
  startedAt: string
  endedAt: string
  durationMs: number
  exitCode: number | null
  timedOut: boolean
  status: "passed" | "failed" | "skipped" | "blocked"
  required: true
  evidenceHash: string
  evidencePath: string
  output: string
}

/** Application-owned evidence, outside agent output. Same-user host access is not tamper-proof. */
export async function createVerificationReceipt(input: {
  binding: ReceiptBinding
  index: number
  npmCli: string | null
  result: ScriptCheckResult
  startedAt: string
  endedAt: string
  durationMs: number
  outputTreeHash: string | null
  receiptDir: string
}): Promise<VerificationReceipt> {
  const { binding, result } = input
  const evidence = await writeArtifactAtomic(input.receiptDir, `check-${input.index + 1}.json`, JSON.stringify(result))
  const output = formatVerificationOutput([result])
  return {
    schemaVersion: 1, checkId: `required-${input.index + 1}`, identity: { ...binding.identity },
    revision: { baseCommit: binding.baseCommit, inputTreeHash: binding.treeHash, outputTreeHash: input.outputTreeHash },
    script: result.script, argv: input.npmCli ? [process.execPath, input.npmCli, "run", result.script] : [],
    cwd: binding.cwd, allowedFiles: [...binding.allowedFiles],
    environment: isIntegrationScript(result.script) ? [{ name: "DATABASE_URL_TEST", condition: "script-managed" }] : [],
    startedAt: input.startedAt, endedAt: input.endedAt, durationMs: input.durationMs,
    exitCode: result.error && result.exitCode === -1 ? null : result.exitCode, timedOut: result.timedOut === true,
    status: scriptCheckStatus(result), required: true, evidenceHash: evidence.sha256,
    evidencePath: `check-${input.index + 1}.json`, output,
  }
}

function isIntegrationScript(script: string): boolean {
  return /(?:^|[:._-])integration(?:$|[:._-])/i.test(script)
}

/** Only runner summaries count; arbitrary test names and application logs are not counters. */
function testSummary(output: string): { passed: number; failed: number; skipped: number; tests: boolean }[] {
  const summaries: { passed: number; failed: number; skipped: number; tests: boolean }[] = []
  try {
    const json = JSON.parse(output.trim())
    const counts = [json.numTotalTests, json.numPassedTests, json.numFailedTests, json.numPendingTests, json.numTodoTests ?? 0]
    if (counts.every((n) => Number.isSafeInteger(n) && n >= 0) && counts[0] === counts.slice(1).reduce((a, b) => a + b, 0)) {
      summaries.push({ passed: counts[1], failed: counts[2] + (json.success === false ? 1 : 0), skipped: counts[3] + counts[4], tests: true })
    }
  } catch { /* Default Vitest output uses summary lines instead of JSON. */ }
  for (const line of output.split(/\r?\n/)) {
    const summary = /^\s*(Tests|Test Files)\s+(.+?)\s+\((\d+)\)\s*$/.exec(line)
    if (!summary) continue
    const parts = summary[2].split(/\s*\|\s*/).map((part) => /^(\d+)\s+(passed|failed|skipped|todo)$/.exec(part.trim()))
    if (parts.some((part) => !part) || parts.reduce((total, part) => total + Number(part![1]), 0) !== Number(summary[3])) continue
    const count = (status: string) => parts.reduce((total, part) => total + (part![2] === status ? Number(part![1]) : 0), 0)
    summaries.push({ passed: count("passed"), failed: count("failed"), skipped: count("skipped") + count("todo"), tests: summary[1] === "Tests" })
  }
  return summaries
}

export function scriptCheckStatus(result: ScriptCheckResult): VerificationReceipt["status"] {
  if (result.timedOut || result.error) return "blocked"
  if (result.exitCode !== 0) return /Missing script:/i.test(`${result.stdout}\n${result.stderr}`) ? "blocked" : "failed"
  const integration = isIntegrationScript(result.script)
  if (!integration && !/(?:^|[:._-])(?:test|tests|vitest)(?:$|[:._-])/i.test(result.script)) return "passed"
  const clean = (text: string) => text.replace(/\x1B\[[0-9;]*[A-Za-z]/g, "")
  const outputs = [result.stdout, result.stderr].map(clean)
  const summaries = outputs.flatMap(testSummary)
  if (summaries.some((summary) => summary.failed > 0)) return "failed"
  // A known test-DB omission invalidates integration even if other tests passed.
  if (integration && outputs.some((output) => /^\s*DATABASE_URL_TEST\s+(?:is\s+)?(?:missing|not set|not configured|not defined|unset)\b/im.test(output))) return "skipped"
  if (summaries.some((summary) => summary.skipped > 0 || (summary.tests && summary.passed === 0))) return "skipped"
  // Unknown integration output cannot prove that integration acceptance actually ran.
  if (integration && !summaries.some((summary) => summary.tests && summary.passed > 0)) return "blocked"
  return "passed"
}

export function classifyRequiredReceipts(receipts: readonly VerificationReceipt[], scripts: readonly string[]): "all-clear" | "clear-failure" | "inconclusive" {
  if (!scripts.length || receipts.length !== scripts.length || receipts.some((r, i) => r.script !== scripts[i] || r.status === "blocked" || r.status === "skipped")) return "inconclusive"
  return receipts.some((r) => r.status === "failed") ? "clear-failure" : "all-clear"
}

/** Agent-supplied receipts are never an input. Call only with the runner's registered records. */
export function requiredReceiptsPassed(receipts: readonly VerificationReceipt[], binding: ReceiptBinding): boolean {
  const validHash = (hash: string | null) => hash !== null && /^[a-f0-9]{40,64}$/i.test(hash)
  return validHash(binding.baseCommit) && validHash(binding.inputTreeHash) && validHash(binding.treeHash) && binding.scripts.length > 0 &&
    receipts.length === binding.scripts.length && receipts.every((r, i) =>
      r.schemaVersion === 1 && r.checkId === `required-${i + 1}` && r.required &&
      JSON.stringify(r.identity) === JSON.stringify(binding.identity) &&
      r.script === binding.scripts[i] && r.cwd === binding.cwd &&
      JSON.stringify(r.allowedFiles) === JSON.stringify(binding.allowedFiles) &&
      r.revision.baseCommit === binding.baseCommit && validHash(r.revision.inputTreeHash) && validHash(r.revision.outputTreeHash) &&
      r.revision.inputTreeHash === (i === 0 ? binding.inputTreeHash : receipts[i - 1].revision.outputTreeHash) &&
      (i !== receipts.length - 1 || r.revision.outputTreeHash === binding.treeHash) &&
      r.status === "passed" && r.exitCode === 0 && !r.timedOut)
}

/** Check registered bytes again after the CLI exits; it shares the worker's OS user. */
export async function verifyRegisteredReceipts(dir: string, registration: { sha256: string }, receipts: readonly VerificationReceipt[]): Promise<boolean> {
  try {
    const stored = await readArtifact(dir, "verification-receipts.json", registration.sha256)
    if (computeSha256(JSON.stringify(receipts)) !== stored.sha256) return false
    for (const receipt of receipts) await readArtifact(dir, receipt.evidencePath, receipt.evidenceHash)
    return true
  } catch {
    return false
  }
}

export async function writeScriptedVerificationArtifacts(outputDir: string, receipts: readonly VerificationReceipt[], toRole: string) {
  const failed = receipts.filter((r) => r.status !== "passed")
  const report = await writeArtifactAtomic(outputDir, "test-report.json", JSON.stringify({
    passed: receipts.length - failed.length, failed: failed.length, counterUnit: "scripts",
    verification: "runner-receipts", agentExtraChecks: "unverified",
    checks: receipts.map((r) => ({ checkId: r.checkId, script: r.script, status: r.status, evidenceHash: r.evidenceHash })),
    failures: failed.map((r) => ({ type: "code", script: r.script, exitCode: r.exitCode, output: r.output })),
  }))
  await writeArtifactAtomic(outputDir, "handoff.json", JSON.stringify({
    fromRole: "qa-engineer", toRole,
    artifacts: [{ path: "test-report.json", type: "application/json", sha256: report.sha256 }], claimedChecks: {},
  }))
}
