import fs from "node:fs"
import path from "node:path"

export const VERIFICATION_SCRIPT_TIMEOUT_MS = 15 * 60_000
export const MAX_TRIMMED_LINES_PER_SCRIPT = 200
export const MAX_VERIFICATION_OUTPUT_BYTES = 16 * 1024

const ANSI_ESCAPE_RE = /\x1B\[[0-9;]*[A-Za-z]/g

const TAIL_SUMMARY_PATTERNS = [
  /^\s*Test Files\s+\d+/i,
  /^\s*Tests\s+\d+/i,
  /^\s*Duration\s+/i,
  /^\s*Errors\s+\d+/i,
  /^\s*Found\s+\d+\s+errors?\b/i,
  /^\s*[✖×✕]\s+\d+\s+problems?\b/i,
]

const FAILURE_OR_ERROR_PATTERNS = [
  /^\s*FAIL\b/,
  /^\s*[×✕❯●]\s+/,
  /^\s*at\s+/,
  /\berror\s+TS\d+:/i,
  /^\s*\d+:\d+\s+error\b/i,
  /^\s*(?:[A-Z][a-zA-Z]*Error|AssertionError|TypeError|ReferenceError|SyntaxError):/,
  /^\s*Error:/,
  /\bDATABASE_URL_TEST\b/i,
  /\b(?:Failed to compile|Type error:|Build error occurred|Cannot find module|Module not found|Command failed|Unhandled|ELIFECYCLE|FATAL)\b/i,
  /^\s*(?:npm\s+(?:error|ERR!)|ERR!)\b/,
  /^\s*(?:Expected|Received):/,
]

/** Locate `npm-cli.js` next to the running Node binary, matching `worktree-setup.ts`. */
export function findNpmCli(): string | null {
  const nodeDir = path.dirname(process.execPath)
  const candidates = [
    path.join(nodeDir, "node_modules", "npm", "bin", "npm-cli.js"), // Windows / nvm-windows
    path.join(nodeDir, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"), // Linux / macOS
  ]
  return candidates.find((c) => fs.existsSync(c)) ?? null
}

function stripAnsi(text: string): string {
  return text.replace(ANSI_ESCAPE_RE, "")
}

function isTailSummaryLine(line: string): boolean {
  return TAIL_SUMMARY_PATTERNS.some((re) => re.test(line))
}

function isRelevantOutputLine(line: string): boolean {
  return FAILURE_OR_ERROR_PATTERNS.some((re) => re.test(line))
}

/**
 * Extract only failed test names, error lines, stack frames, and vitest/tsc tail summary lines
 * from combined script output, capping at `maxLines` while preserving tail summary lines.
 */
export function trimCheckOutput(
  rawOutput: string,
  opts: { exitCode?: number; maxLines?: number } = {}
): string {
  const maxLines = opts.maxLines ?? MAX_TRIMMED_LINES_PER_SCRIPT
  if (maxLines <= 0) return ""
  const cleaned = stripAnsi(rawOutput)
  const allLines = cleaned.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim().length > 0)
  if (allLines.length === 0) return ""

  const body: string[] = []
  const tail: string[] = []

  for (const line of allLines) {
    if (isTailSummaryLine(line)) {
      tail.push(line)
    } else if (isRelevantOutputLine(line)) {
      body.push(line)
    }
  }

  // If a command failed without matching standard error markers, keep its tail lines so callers see why.
  if (body.length === 0 && tail.length === 0 && (opts.exitCode ?? 0) !== 0) {
    const fallbackTail = allLines.slice(-Math.min(20, maxLines))
    return fallbackTail.join("\n")
  }

  const keptTail = tail.slice(-Math.min(tail.length, maxLines))
  const bodyBudget = maxLines - keptTail.length
  if (body.length <= bodyBudget) {
    return [...body, ...keptTail].join("\n")
  }

  if (bodyBudget <= 1) {
    return keptTail.slice(-maxLines).join("\n")
  }

  const keptBody = body.slice(0, bodyBudget - 1)
  const dropped = body.length - keptBody.length
  return [...keptBody, `... (${dropped} more error lines omitted) ...`, ...keptTail].join("\n")
}

export interface ScriptCheckResult {
  script: string
  exitCode: number
  stdout: string
  stderr: string
  timedOut?: boolean
  error?: string
}

/** Format all scripted verification outcomes into `verification-output.md` capped at 16 KB. */
export function formatVerificationOutput(
  results: readonly ScriptCheckResult[],
  opts: { maxLinesPerScript?: number; maxTotalBytes?: number } = {}
): string {
  const maxLinesPerScript = opts.maxLinesPerScript ?? MAX_TRIMMED_LINES_PER_SCRIPT
  const maxTotalBytes = opts.maxTotalBytes ?? MAX_VERIFICATION_OUTPUT_BYTES

  const sections: string[] = ["# Scripted Verification Output", ""]
  for (const res of results) {
    const statusParts = [`exit code: ${res.exitCode}`]
    if (res.timedOut) statusParts.push("timedOut: true")
    if (res.error) statusParts.push(`error: ${res.error}`)
    sections.push(`## \`npm run ${res.script}\` (${statusParts.join(", ")})`)

    const combined = [res.stdout, res.stderr, res.error ? `Error: ${res.error}` : ""].filter(Boolean).join("\n")
    const trimmed = trimCheckOutput(combined, { exitCode: res.exitCode, maxLines: maxLinesPerScript })
    if (trimmed) {
      sections.push("```")
      sections.push(trimmed)
      sections.push("```")
    } else {
      sections.push("_No error or failure output._")
    }
    sections.push("")
  }

  const full = `${sections.join("\n").trimEnd()}\n`
  const buf = Buffer.from(full, "utf8")
  if (buf.length <= maxTotalBytes) return full

  const notice = "\n```\n\n_[truncated to 16 KB]_\n"
  const budget = Math.max(0, maxTotalBytes - Buffer.byteLength(notice, "utf8"))
  const sliced = buf.subarray(0, budget).toString("utf8").replace(/\uFFFD$/, "")
  return `${sliced}${notice}`
}
