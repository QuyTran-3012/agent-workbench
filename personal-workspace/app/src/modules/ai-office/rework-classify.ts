import type { ExecutionStage } from "./adapters/types"

export const REWORK_FLAGS = ["docs", "code", "ui", "security"] as const
export type ReworkFlag = (typeof REWORK_FLAGS)[number]

export interface ReworkPathRule {
  id: string
  flag: ReworkFlag
  description: string
  match: (normalizedPath: string, basename: string) => boolean
}

function hasExtension(normalizedPath: string, extensions: readonly string[]): boolean {
  const lower = normalizedPath.toLowerCase()
  return extensions.some((ext) => lower.endsWith(ext))
}

function hasDirSegment(normalizedPath: string, dirs: readonly string[]): boolean {
  const segments = normalizedPath.split("/")
  // Exclude the final segment (filename) so a file named "docs" is not treated as a "docs/" directory.
  return segments.slice(0, -1).some((seg) => dirs.includes(seg))
}

/** Normalize a repo-relative path to forward slashes without leading "./" or "/". */
export function normalizeRepoPath(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "").replace(/^\/+/, "")
}

/**
 * Declarative path rules mapping repo-relative paths to rework flags.
 * A single path may match multiple rules and accumulate multiple flags.
 */
export const REWORK_PATH_RULES: readonly ReworkPathRule[] = [
  {
    id: "docs-ext",
    flag: "docs",
    description: "Markdown and plain text documentation files",
    match: (p) => hasExtension(p, [".md", ".mdx", ".txt"]),
  },
  {
    id: "docs-dir",
    flag: "docs",
    description: "Files inside a docs/ directory",
    match: (p) => hasDirSegment(p, ["docs"]),
  },
  {
    id: "ui-ext",
    flag: "ui",
    description: "UI component and stylesheet files",
    match: (p) => hasExtension(p, [".tsx", ".jsx", ".css", ".scss"]),
  },
  {
    id: "ui-route-files",
    flag: "ui",
    description: "Next.js route page.* and layout.* files",
    match: (_p, base) => /^(?:page|layout)\.[^/]+$/i.test(base),
  },
  {
    id: "ui-dirs",
    flag: "ui",
    description: "Files under public/, messages/, locales/, or i18n/",
    match: (p) => hasDirSegment(p, ["public", "messages", "locales", "i18n"]),
  },
  {
    id: "code-ext",
    flag: "code",
    description: "TypeScript, JavaScript, and JSON source or test files",
    match: (p) => hasExtension(p, [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json"]),
  },
  {
    id: "security-manifests",
    flag: "security",
    description: "package.json and lockfiles",
    match: (_p, base) =>
      base === "package.json" ||
      base === "package-lock.json" ||
      base === "pnpm-lock.yaml" ||
      base === "yarn.lock",
  },
  {
    id: "security-db-dirs",
    flag: "security",
    description: "Files under prisma/ or migrations/",
    match: (p) => hasDirSegment(p, ["prisma", "migrations"]),
  },
  {
    id: "security-sql",
    flag: "security",
    description: "SQL files",
    match: (p) => hasExtension(p, [".sql"]),
  },
  {
    id: "security-env",
    flag: "security",
    description: "Environment files (.env*)",
    match: (_p, base) => base.startsWith(".env"),
  },
  {
    id: "security-auth-dirs",
    flag: "security",
    description: "Files under auth/ or access/",
    match: (p) => hasDirSegment(p, ["auth", "access"]),
  },
  {
    id: "security-sensitive-names",
    flag: "security",
    description: "Files whose basename contains auth, session, permission, or secret",
    match: (_p, base) => /(?:auth|session|permission|secret)/i.test(base),
  },
  {
    id: "security-middleware-proxy",
    flag: "security",
    description: "middleware.* and proxy.* entrypoints",
    match: (_p, base) => /^(?:middleware|proxy)\.[^/]+$/i.test(base),
  },
  {
    id: "security-containers",
    flag: "security",
    description: "Dockerfile* and docker-compose* files",
    match: (_p, base) => /^(?:dockerfile|docker-compose)/i.test(base),
  },
]

function orderFlags(set: ReadonlySet<ReworkFlag>): ReworkFlag[] {
  return REWORK_FLAGS.filter((flag) => set.has(flag))
}

/**
 * Classify changed repo-relative paths into rework flags using path rules and UI import reachability.
 * Unmatched paths get `code` + `ui`. Non-UI `code` files reachable from `.tsx`/`.jsx` (or `"unknown"`) get `ui`.
 */
export function classifyChangedFiles(
  paths: readonly string[],
  opts: { uiImporters: (filePath: string) => boolean | "unknown" }
): { flags: Set<ReworkFlag>; perFile: Record<string, ReworkFlag[]> } {
  const allFlags = new Set<ReworkFlag>()
  const perFile: Record<string, ReworkFlag[]> = {}

  for (const rawPath of paths) {
    const normalized = normalizeRepoPath(rawPath)
    if (!normalized) continue
    const slashIdx = normalized.lastIndexOf("/")
    const basename = slashIdx >= 0 ? normalized.slice(slashIdx + 1) : normalized

    const fileFlags = new Set<ReworkFlag>()
    for (const rule of REWORK_PATH_RULES) {
      if (rule.match(normalized, basename)) {
        fileFlags.add(rule.flag)
      }
    }

    if (fileFlags.size === 0) {
      fileFlags.add("code")
      fileFlags.add("ui")
    }

    if (fileFlags.has("code") && !fileFlags.has("ui")) {
      const importedByUi = opts.uiImporters(normalized)
      if (importedByUi === true || importedByUi === "unknown") {
        fileFlags.add("ui")
      }
    }

    for (const flag of fileFlags) {
      allFlags.add(flag)
    }
    perFile[normalized] = orderFlags(fileFlags)
  }

  return { flags: allFlags, perFile }
}

/**
 * Extract `Type: <flag>` lines or `"type": "<flag>"` JSON fields from a bug/review report.
 * Unknown or invalid values conservatively return all four flags; absent tags return an empty set.
 */
export function parseTypeTags(reportText: string): Set<ReworkFlag> {
  if (!reportText.trim()) return new Set()

  const found = new Set<ReworkFlag>()
  let sawAnyTag = false

  const consumeValue = (raw: string): boolean => {
    sawAnyTag = true
    const normalized = raw.trim().toLowerCase()
    if ((REWORK_FLAGS as readonly string[]).includes(normalized)) {
      found.add(normalized as ReworkFlag)
      return true
    }
    return false
  }

  for (const match of reportText.matchAll(/^\s*(?:[-*]\s*)?Type:\s*(.*)$/gim)) {
    if (!consumeValue(match[1] ?? "")) {
      return new Set(REWORK_FLAGS)
    }
  }

  for (const match of reportText.matchAll(/"type"\s*:\s*"([^"]*)"/gi)) {
    if (!consumeValue(match[1] ?? "")) {
      return new Set(REWORK_FLAGS)
    }
  }

  return sawAnyTag ? found : new Set()
}

/** Whether a change with these flags needs `stage` to run again. Unknown stages always run. */
export function stageNeededByFlags(stage: ExecutionStage, flags: ReadonlySet<ReworkFlag>): boolean {
  if (stage === "verification") return flags.has("code") || flags.has("ui") || flags.has("security")
  if (stage === "security") return flags.has("security")
  if (stage === "browser-qa") return flags.has("ui")
  return true
}

export interface SkippedReworkStage {
  stage: ExecutionStage
  reason: string
}

/**
 * Determine which stages strictly after `implementation` up to and including `final-review`
 * must run for a rework cycle, keeping original workflow order.
 */
export function planReworkStages(input: {
  stages: readonly ExecutionStage[]
  failedStage: ExecutionStage | null | undefined
  flags: ReadonlySet<ReworkFlag>
  succeededOnce: ReadonlySet<ExecutionStage>
  changedFiles?: readonly string[]
}): { run: ExecutionStage[]; skipped: SkippedReworkStage[] } {
  const { stages, failedStage, flags, succeededOnce, changedFiles } = input

  const implIdx = stages.indexOf("implementation")
  const startIdx = implIdx >= 0 ? implIdx + 1 : 0
  const reviewIdx = stages.indexOf("final-review")
  const gitIdx = stages.indexOf("git")
  const endIdx =
    reviewIdx >= 0 ? reviewIdx + 1 : gitIdx >= 0 ? gitIdx : stages.length

  const candidateStages = stages.slice(startIdx, endIdx)
  const run: ExecutionStage[] = []
  const skipped: SkippedReworkStage[] = []

  const flagLabel = flags.size > 0 ? orderFlags(flags).join(", ") : "none"
  const filesPreview =
    changedFiles && changedFiles.length > 0
      ? ` (${changedFiles.slice(0, 3).join(", ")}${changedFiles.length > 3 ? ", …" : ""})`
      : ""

  for (const stage of candidateStages) {
    if (stage === "final-review") {
      run.push(stage)
      continue
    }
    if (stage === failedStage || !succeededOnce.has(stage)) {
      run.push(stage)
      continue
    }

    if (stageNeededByFlags(stage, flags)) {
      // Any stage without a skip rule also lands here and runs conservatively.
      run.push(stage)
      continue
    }
    const why =
      stage === "verification" ? "do not touch code/ui/security" : stage === "security" ? "have no security impact" : "have no UI impact"
    skipped.push({ stage, reason: `skipped ${stage}: flags [${flagLabel}] ${why}${filesPreview}` })
  }

  return { run, skipped }
}
