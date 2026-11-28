import type { SelectiveRerunMode } from "./pipeline"

export const MAX_DELTA_CHANGED_LINES = 200
export const MAX_DELTA_CHANGED_FILES = 5
export const MAX_EXTRACTED_FUNCTIONS = 15
export const MAX_CALL_SITE_LINES = 100
export const MAX_CALL_SITES_BYTES = 16 * 1024

const JS_TS_KEYWORDS = new Set([
  "if",
  "else",
  "for",
  "while",
  "do",
  "switch",
  "case",
  "catch",
  "finally",
  "try",
  "return",
  "throw",
  "new",
  "delete",
  "typeof",
  "void",
  "await",
  "yield",
  "import",
  "export",
  "from",
  "function",
  "async",
  "class",
  "constructor",
  "super",
  "this",
  "default",
  "const",
  "let",
  "var",
  "true",
  "false",
  "null",
  "undefined",
  "get",
  "set",
  "static",
  "public",
  "private",
  "protected",
  "override",
  "readonly",
])

/** Returns true only when every Verdict line in the review says `changes`. */
export function hasChangesVerdict(reviewText: string): boolean {
  const found = [...reviewText.matchAll(/^\s*Verdict:\s*(\S+)\s*$/gim)].map((m) => m[1].toLowerCase())
  return found.length > 0 && new Set(found).size === 1 && found[0] === "changes"
}

/** Count changed (+/-) lines and changed files in a unified git diff. */
export function countDiffChanges(diff: string): { changedLines: number; fileCount: number } {
  if (!diff.trim()) return { changedLines: 0, fileCount: 0 }
  const lines = diff.split(/\r?\n/)
  const sawHeaders = lines.some((l) => l.startsWith("diff --git ") || l.startsWith("@@ "))

  let changedLines = 0
  let gitDiffCount = 0
  let plusFileCount = 0
  let inHunk = false

  for (const line of lines) {
    if (line.startsWith("diff --git ")) {
      gitDiffCount++
      inHunk = false
      continue
    }
    if (line.startsWith("@@ ")) {
      inHunk = true
      continue
    }
    if (!inHunk && line.startsWith("+++ ")) {
      plusFileCount++
      continue
    }
    if (!inHunk && line.startsWith("--- ")) {
      continue
    }
    if (inHunk) {
      if (line.startsWith("+") || line.startsWith("-")) changedLines++
    } else if (!sawHeaders) {
      if ((line.startsWith("+") && !line.startsWith("+++ ")) || (line.startsWith("-") && !line.startsWith("--- "))) {
        changedLines++
      }
    }
  }

  const fileCount = gitDiffCount > 0 ? gitDiffCount : plusFileCount
  return { changedLines, fileCount }
}

function addCandidate(out: string[], seen: Set<string>, rawName: string | undefined, maxNames: number): void {
  if (!rawName || out.length >= maxNames) return
  if (JS_TS_KEYWORDS.has(rawName)) return
  if (seen.has(rawName)) return
  seen.add(rawName)
  out.push(rawName)
}

function matchDeclarationNames(line: string): string[] {
  const names: string[] = []
  const patterns = [
    /\b(?:export\s+(?:default\s+)?)?(?:async\s+)?function\*?\s+([A-Za-z_$][\w$]*)\s*[<(]/g,
    /\b(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*(?::[^=>]+)?=>|[A-Za-z_$][\w$]*\s*=>)/g,
    /^\s*(?:(?:public|private|protected|static|override|async)\s+)+([A-Za-z_$][\w$]*)\s*[<(]/g,
    /^\s*(?:async\s+)?def\s+([A-Za-z_][\w]*)\s*\(/g,
  ]
  for (const re of patterns) {
    for (const m of line.matchAll(re)) {
      if (m[1]) names.push(m[1])
    }
  }
  return names
}

/**
 * Best-effort extraction of exported/declared function names changed in unified diff hunks
 * (from both hunk headers and +/- lines).
 */
export function extractChangedFunctionNames(diff: string, maxNames = MAX_EXTRACTED_FUNCTIONS): string[] {
  if (!diff.trim() || maxNames <= 0) return []
  const lines = diff.split(/\r?\n/)
  const sawHeaders = lines.some((l) => l.startsWith("diff --git ") || l.startsWith("@@ "))
  const out: string[] = []
  const seen = new Set<string>()
  let inHunk = false

  for (const line of lines) {
    if (out.length >= maxNames) break
    if (line.startsWith("diff --git ")) {
      inHunk = false
      continue
    }
    const hunkMatch = line.match(/^@@ [^@]+ @@\s*(.*)$/)
    if (hunkMatch) {
      inHunk = true
      const context = hunkMatch[1]?.trim() ?? ""
      if (context) {
        const declNames = matchDeclarationNames(context)
        if (declNames.length > 0) {
          for (const name of declNames) addCandidate(out, seen, name, maxNames)
        } else {
          const fallback = context.match(/\b([A-Za-z_$][\w$]*)\s*[<(]/)
          addCandidate(out, seen, fallback?.[1], maxNames)
        }
      }
      continue
    }
    const isChanged = inHunk
      ? line.startsWith("+") || line.startsWith("-")
      : !sawHeaders && ((line.startsWith("+") && !line.startsWith("+++ ")) || (line.startsWith("-") && !line.startsWith("--- ")))
    if (!isChanged) continue

    const codeLine = line.slice(1)
    for (const name of matchDeclarationNames(codeLine)) {
      addCandidate(out, seen, name, maxNames)
    }
  }

  return out
}

/** Parse `changedFiles` array from `rework-files.json`, returning null when malformed. */
export function parseReworkFilesJson(content: string): string[] | null {
  try {
    const parsed = JSON.parse(content) as { changedFiles?: unknown }
    if (!parsed || !Array.isArray(parsed.changedFiles)) return null
    if (!parsed.changedFiles.every((f) => typeof f === "string" && f.trim().length > 0)) return null
    return parsed.changedFiles
  } catch {
    return null
  }
}

export type ReviewModeDecision =
  | {
      mode: "delta"
      changedLines: number
      changedFilesCount: number
      functionNames: string[]
    }
  | {
      mode: "full"
      reason: string
    }

/** Decide whether final-review can run in delta mode or must fall back to full review. */
export function decideFinalReviewMode(input: {
  selectiveRerunMode: SelectiveRerunMode
  previousReviewText: string | null | undefined
  reworkDiff: string | null | undefined
  changedFiles: readonly string[] | null | undefined
}): ReviewModeDecision {
  if (input.selectiveRerunMode !== "on") {
    return { mode: "full", reason: "selective_rerun_disabled" }
  }
  if (!input.previousReviewText || !hasChangesVerdict(input.previousReviewText)) {
    return { mode: "full", reason: "no_previous_changes_review" }
  }
  if (!input.reworkDiff || !input.reworkDiff.trim()) {
    return { mode: "full", reason: "missing_rework_diff" }
  }
  if (input.reworkDiff.includes("[truncated: diff exceeded")) {
    return { mode: "full", reason: "truncated_rework_diff" }
  }
  if (!input.changedFiles || input.changedFiles.length === 0) {
    return { mode: "full", reason: "missing_changed_files" }
  }
  if (input.changedFiles.length > MAX_DELTA_CHANGED_FILES) {
    return { mode: "full", reason: "too_many_files" }
  }
  const { changedLines } = countDiffChanges(input.reworkDiff)
  if (changedLines > MAX_DELTA_CHANGED_LINES) {
    return { mode: "full", reason: "too_many_changed_lines" }
  }
  return {
    mode: "delta",
    changedLines,
    changedFilesCount: input.changedFiles.length,
    functionNames: extractChangedFunctionNames(input.reworkDiff),
  }
}

export interface CallSiteGroup {
  name: string
  matches: readonly string[]
}

/** Format capped `git grep -n -w` call-site output into `call-sites.md`. */
export function formatCallSitesMarkdown(
  groups: readonly CallSiteGroup[],
  opts: { maxLines?: number; maxBytes?: number } = {}
): string {
  const maxLines = opts.maxLines ?? MAX_CALL_SITE_LINES
  const maxBytes = opts.maxBytes ?? MAX_CALL_SITES_BYTES
  const header = "# Changed function call sites\n\n"
  const nonEmpty = groups.filter((g) => g.matches.length > 0)
  if (nonEmpty.length === 0) {
    return `${header}_No call sites found._\n`
  }

  const outLines: string[] = ["# Changed function call sites", ""]
  let usedLines = 0
  let truncated = false

  for (const group of nonEmpty) {
    if (usedLines >= maxLines) {
      truncated = true
      break
    }
    outLines.push(`## \`${group.name}\``)
    for (const match of group.matches) {
      if (usedLines >= maxLines) {
        truncated = true
        break
      }
      outLines.push(`- ${match}`)
      usedLines++
    }
    outLines.push("")
  }

  if (truncated) {
    outLines.push(`_Truncated at ${maxLines} call-site lines._`)
  }

  const text = `${outLines.join("\n").trimEnd()}\n`
  const buf = Buffer.from(text, "utf8")
  if (buf.length <= maxBytes) return text

  const notice = "\n\n_[truncated to 16 KB]_\n"
  const budget = Math.max(0, maxBytes - Buffer.byteLength(notice, "utf8"))
  const sliced = buf.subarray(0, budget).toString("utf8").replace(/\uFFFD$/, "")
  return `${sliced}${notice}`
}
