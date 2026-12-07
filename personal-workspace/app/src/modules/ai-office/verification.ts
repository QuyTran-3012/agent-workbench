import { requiredReceiptsPassed, type ReceiptBinding, type VerificationReceipt } from "./verification-receipts"
import { z } from "zod"
import type { StageRunOutcome } from "./adapters/types"
import { readArtifact } from "./artifacts"
import type { PrismaClient } from "@/generated/prisma/client"

export const MAX_FIX_CYCLES = 3
/** Automatic fix cycles a final review may trigger. A second `changes` usually needs a decision the developer cannot make (scope, approvals), so stop instead of repeating the whole chain. */
export const MAX_REVIEW_FIX_CYCLES = 2

const TestReportSchema = z.object({ passed: z.number().int().min(0), failed: z.number().int().min(0) })
export type TestReport = z.infer<typeof TestReportSchema>

/** Throws if test-report.json is missing or malformed: callers treat that as a failed verification. */
export async function readTestReport(outputDir: string): Promise<TestReport> {
  // Oversize/unreadable files throw here too; callers treat any throw as failed verification.
  const { content } = await readArtifact(outputDir, "test-report.json")
  return TestReportSchema.parse(JSON.parse(content))
}

/** Legacy counters remain readable but carry no independent verification claim. */
export function verificationPassed(
  report: TestReport,
  outcome: Pick<StageRunOutcome, "exitCode"> & Partial<Pick<StageRunOutcome, "timedOut" | "errorKind">>,
  canonical?: { receipts: readonly VerificationReceipt[]; binding: ReceiptBinding }
): boolean {
  if (outcome.exitCode !== 0 || outcome.timedOut || outcome.errorKind || report.failed !== 0) return false
  return canonical ? requiredReceiptsPassed(canonical.receipts, canonical.binding) : report.passed > 0
}

export const BrowserReportSchema = z.object({
  passed: z.number().int().min(0),
  failed: z.number().int().min(0),
  skipped: z.boolean().optional(),
  reason: z.string().optional(),
})
export type BrowserReport = z.infer<typeof BrowserReportSchema>

/** Throws if browser-report.json is missing or malformed: callers treat that as a failed verification. */
export async function readBrowserReport(outputDir: string): Promise<BrowserReport> {
  const { content } = await readArtifact(outputDir, "browser-report.json")
  return BrowserReportSchema.parse(JSON.parse(content))
}

export function browserQaPassed(
  report: BrowserReport,
  outcome: Pick<StageRunOutcome, "exitCode">
): boolean {
  return (
    outcome.exitCode === 0 &&
    report.failed === 0 &&
    (report.passed > 0 || (report.skipped === true && Boolean(report.reason?.trim())))
  )
}

/** Implementation runs of this task run, minus the first (which is not a fix). Paused/cancelled runs were interrupted, not fix attempts. */
export async function fixCyclesUsed(
  db: Pick<PrismaClient, "aiOfficeAgentRun">,
  taskRunId: string
): Promise<number> {
  const n = await db.aiOfficeAgentRun.count({ where: { taskRunId, stage: "implementation", status: { notIn: ["paused", "cancelled"] } } })
  return Math.max(0, n - 1)
}

export class FixCyclesExhaustedError extends Error {
  constructor(public readonly cycles: number) {
    super(`Fix cycles exhausted (${cycles}/${MAX_FIX_CYCLES}); retrying would exceed the budget.`)
    this.name = "FixCyclesExhaustedError"
  }
}
