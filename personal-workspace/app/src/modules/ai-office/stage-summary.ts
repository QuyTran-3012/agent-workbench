import "server-only"

import * as fs from "node:fs"
import * as path from "node:path"
import { assertNoSymlinks, assertSafeArtifactPath } from "./artifacts"
import { redactSecrets } from "./adapters/claude"

export interface StageSummaryFile {
  path: string
  status: string
}

export interface StageSummaryCommand {
  command: string
  exitCode: number
}

export interface StageSummaryFailure {
  name: string
  message: string
}

export interface StageSummaryFinding {
  file: string | null
  problem: string
  fix: string | null
}

export interface StageSummary {
  files: StageSummaryFile[]
  commands: StageSummaryCommand[]
  tests: {
    passed: number | null
    failed: number | null
  }
  failures: StageSummaryFailure[]
  verdict: string | null
  findings: StageSummaryFinding[]
}

const MAX_READ_BYTES = 512 * 1024
const MAX_FILES = 200
const MAX_COMMANDS = 100
const MAX_FAILURES = 50
const MAX_FINDINGS = 50
const MAX_MESSAGE_CHARS = 500

export function emptyStageSummary(): StageSummary {
  return {
    files: [],
    commands: [],
    tests: { passed: null, failed: null },
    failures: [],
    verdict: null,
    findings: [],
  }
}

function capText(value: string, max = MAX_MESSAGE_CHARS): string {
  const normalized = value.replace(/\r\n/g, "\n").trim()
  if (normalized.length <= max) return normalized
  return `${normalized.slice(0, max - 3)}...`
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
}

function cleanInlineMarkdown(value: string): string {
  return value.trim().replace(/^[`*]+|[`*]+$/g, "").trim()
}

async function readSafeRunSubfile(runDir: string, relativePath: string): Promise<string | null> {
  if (!runDir || typeof runDir !== "string") return null
  try {
    const normalizedRoot = path.resolve(runDir)
    const targetPath = assertSafeArtifactPath(normalizedRoot, relativePath)
    await assertNoSymlinks(targetPath, normalizedRoot)

    const stat = await fs.promises.stat(targetPath)
    if (!stat.isFile()) return null

    let rawContent: string
    if (stat.size <= MAX_READ_BYTES) {
      const buf = await fs.promises.readFile(targetPath)
      rawContent = buf.toString("utf-8")
    } else {
      const buf = Buffer.alloc(MAX_READ_BYTES)
      const fd = await fs.promises.open(targetPath, "r")
      try {
        const { bytesRead } = await fd.read(buf, 0, MAX_READ_BYTES, 0)
        rawContent = buf.subarray(0, bytesRead).toString("utf-8")
      } finally {
        await fd.close()
      }
    }

    return redactSecrets(rawContent)
  } catch {
    return null
  }
}

function parseJsonObject(raw: string | null): unknown {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function parseChangedFiles(raw: string | null): StageSummaryFile[] {
  const parsed = parseJsonObject(raw)
  if (!parsed) return []

  const rawList = Array.isArray(parsed)
    ? parsed
    : typeof parsed === "object" && Array.isArray((parsed as { files?: unknown }).files)
      ? (parsed as { files: unknown[] }).files
      : []

  const files: StageSummaryFile[] = []
  for (const item of rawList) {
    if (files.length >= MAX_FILES) break
    if (!item || typeof item !== "object") continue
    const rec = item as Record<string, unknown>
    const filePath = nonEmptyString(rec.path)
    if (!filePath) continue
    const status =
      nonEmptyString(rec.status) ?? nonEmptyString(rec.action) ?? "modified"
    files.push({
      path: capText(filePath),
      status: capText(status),
    })
  }
  return files
}

function parseTestReport(raw: string | null): {
  tests: { passed: number | null; failed: number | null }
  commands: StageSummaryCommand[]
  failures: StageSummaryFailure[]
} {
  const parsed = parseJsonObject(raw)
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      tests: { passed: null, failed: null },
      commands: [],
      failures: [],
    }
  }

  const obj = parsed as Record<string, unknown>
  const passed = isNonNegativeNumber(obj.passed) ? Math.trunc(obj.passed) : null
  const failed = isNonNegativeNumber(obj.failed) ? Math.trunc(obj.failed) : null

  const commands: StageSummaryCommand[] = []
  if (Array.isArray(obj.commands)) {
    for (const item of obj.commands) {
      if (commands.length >= MAX_COMMANDS) break
      if (!item || typeof item !== "object") continue
      const rec = item as Record<string, unknown>
      const command = nonEmptyString(rec.command)
      if (!command) continue
      if (typeof rec.exitCode !== "number" || !Number.isFinite(rec.exitCode)) continue
      commands.push({
        command: capText(command),
        exitCode: Math.trunc(rec.exitCode),
      })
    }
  }

  const failures: StageSummaryFailure[] = []
  if (Array.isArray(obj.failures)) {
    for (const item of obj.failures) {
      if (failures.length >= MAX_FAILURES) break
      if (!item || typeof item !== "object") continue
      const rec = item as Record<string, unknown>
      const name =
        nonEmptyString(rec.test) ??
        nonEmptyString(rec.name) ??
        nonEmptyString(rec.command) ??
        nonEmptyString(rec.file) ??
        nonEmptyString(rec.type) ??
        "Lỗi"
      const message =
        nonEmptyString(rec.output) ??
        nonEmptyString(rec.message) ??
        nonEmptyString(rec.analysis) ??
        nonEmptyString(rec.rootCause) ??
        ""
      failures.push({
        name: capText(name),
        message: capText(message),
      })
    }
  }

  return {
    tests: { passed, failed },
    commands,
    failures,
  }
}

function parseVerificationOutput(raw: string | null): StageSummaryCommand[] {
  if (!raw) return []
  const commands: StageSummaryCommand[] = []
  const lines = raw.split(/\r?\n/)
  const headerRe = /^##\s+`?(.+?)`?\s*\(exit code:\s*(-?\d+)(?:,\s*[^)]*)?\)\s*$/

  for (const line of lines) {
    if (commands.length >= MAX_COMMANDS) break
    const match = headerRe.exec(line.trim())
    if (!match) continue
    const command = nonEmptyString(match[1])
    const exitCode = Number.parseInt(match[2], 10)
    if (!command || !Number.isFinite(exitCode)) continue
    commands.push({
      command: capText(command),
      exitCode,
    })
  }
  return commands
}

function mergeCommands(
  primary: StageSummaryCommand[],
  fallback: StageSummaryCommand[]
): StageSummaryCommand[] {
  const seen = new Set<string>()
  const merged: StageSummaryCommand[] = []
  for (const item of [...primary, ...fallback]) {
    if (merged.length >= MAX_COMMANDS) break
    if (seen.has(item.command)) continue
    seen.add(item.command)
    merged.push(item)
  }
  return merged
}

function extractReviewField(chunk: string, fieldName: string, stopLabels: string[]): string {
  const stopPattern = stopLabels.join("|")
  const re = new RegExp(
    `^\\s*(?:[-*]\\s*)?(?:\\*{1,2})?${fieldName}:(?:\\*{1,2})?\\s*([\\s\\S]*?)(?=^\\s*(?:[-*]\\s*)?(?:\\*{1,2})?(?:${stopPattern}):|^\\s*#{1,6}\\s|^\\s*---\\s*$|$(?![\\s\\S]))`,
    "im"
  )
  const match = re.exec(chunk)
  return match ? match[1].trim() : ""
}

function parseReviewMarkdown(raw: string | null): {
  verdict: string | null
  findings: StageSummaryFinding[]
} {
  if (!raw) return { verdict: null, findings: [] }

  const verdictMatch = /^\s*Verdict:\s*(?:\*{1,2}|`)?([a-zA-Z][a-zA-Z0-9_-]*)(?:\*{1,2}|`)?(?=\s|[.,;:]|$)/im.exec(
    raw
  )
  const verdict = verdictMatch ? verdictMatch[1].toLowerCase() : null

  const lines = raw.split(/\r?\n/)
  const fileLineRe = /^\s*(?:[-*]\s*)?(?:\*{1,2})?File:(?:\*{1,2})?\s*(.*)$/i
  const problemLineRe = /^\s*(?:[-*]\s*)?(?:\*{1,2})?Problem:(?:\*{1,2})?\s*(.*)$/i
  const stopLabels = ["File", "Problem", "Fix", "Owner", "Scope", "Type", "Not checked"]

  const fileStarts = lines.flatMap((l, i) => (fileLineRe.test(l) ? [i] : []))
  const findings: StageSummaryFinding[] = []

  if (fileStarts.length > 0) {
    for (let idx = 0; idx < fileStarts.length; idx++) {
      if (findings.length >= MAX_FINDINGS) break
      const start = fileStarts[idx]
      const end = fileStarts[idx + 1] ?? lines.length
      const chunk = lines.slice(start, end).join("\n")

      const fileMatch = fileLineRe.exec(lines[start])
      const rawFile = fileMatch ? cleanInlineMarkdown(fileMatch[1]) : ""
      const file = rawFile ? capText(rawFile) : null

      const problem = extractReviewField(chunk, "Problem", stopLabels)
      if (!problem) continue

      const rawFix = extractReviewField(chunk, "Fix", stopLabels)
      findings.push({
        file,
        problem: capText(problem),
        fix: rawFix ? capText(rawFix) : null,
      })
    }
  } else {
    const problemStarts = lines.flatMap((l, i) => (problemLineRe.test(l) ? [i] : []))
    for (let idx = 0; idx < problemStarts.length; idx++) {
      if (findings.length >= MAX_FINDINGS) break
      const start = problemStarts[idx]
      const end = problemStarts[idx + 1] ?? lines.length
      const chunk = lines.slice(start, end).join("\n")
      const problem = extractReviewField(chunk, "Problem", stopLabels)
      if (!problem) continue
      const rawFix = extractReviewField(chunk, "Fix", stopLabels)
      findings.push({
        file: null,
        problem: capText(problem),
        fix: rawFix ? capText(rawFix) : null,
      })
    }
  }

  return { verdict, findings }
}

/**
 * Read a best-effort summary of what a stage run did from files inside `runDir`.
 * Never throws; missing or malformed files leave their corresponding fields empty.
 */
export async function readStageSummary(runDir: string): Promise<StageSummary> {
  if (!runDir || typeof runDir !== "string") {
    return emptyStageSummary()
  }

  try {
    const [changedFilesRaw, testReportRaw, verificationOutputRaw, finalReviewRaw] =
      await Promise.all([
        readSafeRunSubfile(runDir, "out/changed-files.json"),
        readSafeRunSubfile(runDir, "out/test-report.json"),
        readSafeRunSubfile(runDir, "verification-output.md"),
        readSafeRunSubfile(runDir, "out/final-review.md"),
      ])

    const files = parseChangedFiles(changedFilesRaw)

    const effectiveTestReportRaw =
      testReportRaw ?? (await readSafeRunSubfile(runDir, "out/browser-report.json"))
    const parsedReport = parseTestReport(effectiveTestReportRaw)
    const verificationCommands = parseVerificationOutput(verificationOutputRaw)
    const commands = mergeCommands(parsedReport.commands, verificationCommands)

    const effectiveReviewRaw =
      finalReviewRaw ?? (await readSafeRunSubfile(runDir, "out/security-report.md"))
    const review = parseReviewMarkdown(effectiveReviewRaw)

    return {
      files,
      commands,
      tests: parsedReport.tests,
      failures: parsedReport.failures,
      verdict: review.verdict,
      findings: review.findings,
    }
  } catch {
    return emptyStageSummary()
  }
}
