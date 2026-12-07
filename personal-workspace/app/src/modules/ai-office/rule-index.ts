import { createHash } from "node:crypto"
import fsp from "node:fs/promises"
import path from "node:path"
import { parse as parseYaml } from "yaml"
import { z } from "zod"

export const RULE_LAYERS = [
  "core",
  "workflow",
  "stack",
  "syntax",
  "test",
  "case",
  "project",
] as const

export type RuleLayer = (typeof RULE_LAYERS)[number]

const BASELINE_ROLE_RULE_FILES = new Set([
  "global.md",
  "architecture.md",
  "coding.md",
  "testing.md",
  "security.md",
  "deployment.md",
  "browser-qa.md",
])

const MatchClauseSchema = z
  .object({
    tags: z.array(z.string().min(1)).optional(),
    paths: z.array(z.string().min(1)).optional(),
    productCases: z.array(z.string().min(1)).optional(),
  })
  .strict()
  .refine(
    (clause) =>
      (clause.tags?.length ?? 0) > 0 ||
      (clause.paths?.length ?? 0) > 0 ||
      (clause.productCases?.length ?? 0) > 0,
    {
      message:
        "Match clause must specify at least one non-empty tags, paths, or productCases array",
    }
  )

const MatchSchema = z
  .object({
    any: z.array(MatchClauseSchema).min(1),
  })
  .strict()

const RuleEntrySchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/),
    version: z.union([z.number().int().positive(), z.string().min(1)]),
    path: z.string().min(1),
    summary: z.string().min(1),
    layer: z.enum(RULE_LAYERS),
    priority: z.number().int().min(0).max(1000),
    always: z.boolean().optional().default(false),
    required: z.boolean().optional().default(true),
    stages: z.array(z.string().min(1)).optional(),
    match: MatchSchema.optional(),
    owner: z.string().min(1).optional(),
    source: z.string().min(1).optional(),
  })
  .strict()

const RuleIndexSchema = z
  .object({
    version: z.literal(1),
    rules: z.array(RuleEntrySchema).min(1),
  })
  .strict()

export type RuleMatchClause = z.infer<typeof MatchClauseSchema>
export type RuleMatch = z.infer<typeof MatchSchema>
export type RuleIndexEntry = z.infer<typeof RuleEntrySchema>

export interface LoadedRuleEntry extends RuleIndexEntry {
  realPath?: string
  sha256?: string
  text?: string
  estimatedTokens?: number
  status: "ok" | "missing"
  issue?: string
}

export interface RuleIndex {
  version: 1
  rulesDir: string
  indexPath: string
  indexDigest: string
  entries: LoadedRuleEntry[]
}

export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, "\n")
}

export function sha256Lf(text: string): string {
  return createHash("sha256")
    .update(normalizeLineEndings(text), "utf8")
    .digest("hex")
}

export function estimateRuleTokens(text: string): number {
  const normalized = normalizeLineEndings(text)
  if (!normalized) return 0
  return Math.ceil(normalized.length / 4)
}

export function isInsideRoot(rootReal: string, target: string): boolean {
  const rel = path.relative(rootReal, target)
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)
}

function validateRelativeRulePath(relPath: string): void {
  if (!relPath || relPath.includes("\0")) {
    throw new Error(`Invalid rule path: ${relPath}`)
  }
  if (relPath.includes("\\") || /^[A-Za-z]:/.test(relPath)) {
    throw new Error(`Rule path must be POSIX relative: ${relPath}`)
  }
  if (path.isAbsolute(relPath)) {
    throw new Error(`Rule path must not be absolute: ${relPath}`)
  }
  const segments = relPath.split("/")
  if (segments.some((s) => s === "" || s === "." || s === "..")) {
    throw new Error(`Rule path contains invalid segment: ${relPath}`)
  }
}

export async function resolveSafeRulePath(
  rulesDir: string,
  relPath: string
): Promise<{
  rulesRootReal: string
  candidate: string
  realPath: string
} | null> {
  validateRelativeRulePath(relPath)
  const rulesRootReal = await fsp.realpath(rulesDir)
  const candidate = path.resolve(rulesRootReal, relPath)
  if (!isInsideRoot(rulesRootReal, candidate)) {
    throw new Error(`Rule path escapes rules root: ${relPath}`)
  }

  let lstat: Awaited<ReturnType<typeof fsp.lstat>> | null = null
  try {
    lstat = await fsp.lstat(candidate)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return null
    }
    throw new Error(`Rule path unreadable: ${relPath}`)
  }

  let realPath: string
  try {
    realPath = await fsp.realpath(candidate)
  } catch {
    if (lstat.isSymbolicLink()) {
      throw new Error(`Rule symlink broken or escapes rules root: ${relPath}`)
    }
    throw new Error(`Rule path unresolvable: ${relPath}`)
  }

  if (!isInsideRoot(rulesRootReal, realPath)) {
    throw new Error(`Rule path escapes rules root via symlink: ${relPath}`)
  }

  const stat = await fsp.stat(realPath)
  if (!stat.isFile()) {
    throw new Error(`Rule path is not a regular file: ${relPath}`)
  }

  return { rulesRootReal, candidate, realPath }
}

export async function readRuleFileSafe(
  rulesDir: string,
  relPath: string,
  options?: { optional?: boolean }
): Promise<{ text: string; sha256: string; realPath: string } | null> {
  const resolved = await resolveSafeRulePath(rulesDir, relPath)
  if (!resolved) {
    if (options?.optional) return null
    throw new Error(`Rule file unreadable: ${relPath}`)
  }

  try {
    const raw = await fsp.readFile(resolved.realPath, "utf-8")
    const text = normalizeLineEndings(raw)
    return {
      text,
      sha256: sha256Lf(text),
      realPath: resolved.realPath,
    }
  } catch {
    throw new Error(`Rule file unreadable: ${relPath}`)
  }
}

export function assertNonCollidingRuleId(id: string): void {
  if (id === "project" || id.startsWith("project-") || id === "task-rules") {
    throw new Error(`Reserved rule id cannot be used in rule index: ${id}`)
  }
}

export function parseRuleIndexYaml(yamlText: string): {
  version: 1
  rules: RuleIndexEntry[]
} {
  let parsedYaml: unknown
  try {
    parsedYaml = parseYaml(yamlText)
  } catch (err) {
    throw new Error(
      `Malformed rule index YAML: ${err instanceof Error ? err.message : String(err)}`
    )
  }

  const parsed = RuleIndexSchema.parse(parsedYaml)
  const seenIds = new Set<string>()
  const seenPaths = new Set<string>()
  let coreEntry: RuleIndexEntry | null = null

  for (const entry of parsed.rules) {
    assertNonCollidingRuleId(entry.id)
    if (seenIds.has(entry.id)) {
      throw new Error(`Duplicate rule id in rule index: ${entry.id}`)
    }
    seenIds.add(entry.id)

    validateRelativeRulePath(entry.path)
    if (seenPaths.has(entry.path)) {
      throw new Error(`Duplicate rule path in rule index: ${entry.path}`)
    }
    seenPaths.add(entry.path)

    if (entry.id === "core") {
      coreEntry = entry
      if (entry.layer !== "core" || !entry.required) {
        throw new Error(
          "Core rule entry must have layer 'core' and required=true"
        )
      }
    }

    if (BASELINE_ROLE_RULE_FILES.has(entry.path) && !entry.required) {
      throw new Error(
        `Baseline role rule cannot be marked optional: ${entry.id} (${entry.path})`
      )
    }
  }

  if (!coreEntry) {
    throw new Error("Rule index must declare required 'core' rule")
  }

  for (const entry of parsed.rules) {
    if (
      entry.id !== coreEntry.id &&
      entry.required &&
      entry.priority >= coreEntry.priority
    ) {
      throw new Error(
        `Required rule '${entry.id}' priority (${entry.priority}) cannot be >= core priority (${coreEntry.priority})`
      )
    }
  }

  return parsed
}

export async function loadRuleIndex(
  rulesDir: string,
  options?: { indexPath?: string }
): Promise<RuleIndex> {
  const rulesRootReal = await fsp.realpath(rulesDir)
  const rawBase = path.resolve(rulesDir)
  const indexRel = options?.indexPath
    ? path.relative(rawBase, path.resolve(rawBase, options.indexPath))
    : "index.yaml"

  if (
    !indexRel ||
    indexRel.startsWith("..") ||
    path.isAbsolute(indexRel) ||
    indexRel.includes("\\")
  ) {
    throw new Error("Rule index path escapes rules root")
  }

  const indexResolved = await resolveSafeRulePath(rulesRootReal, indexRel)
  if (!indexResolved) {
    throw new Error(`Rule index not found: ${indexRel}`)
  }

  const rawIndex = await fsp.readFile(indexResolved.realPath, "utf-8")
  const normalizedIndex = normalizeLineEndings(rawIndex)
  const indexDigest = sha256Lf(normalizedIndex)
  const parsed = parseRuleIndexYaml(normalizedIndex)

  const entries: LoadedRuleEntry[] = []
  for (const entry of parsed.rules) {
    const fileData = await readRuleFileSafe(rulesRootReal, entry.path, {
      optional: true,
    })

    if (!fileData) {
      if (entry.required) {
        throw new Error(
          `Required rule file missing: ${entry.id} (${entry.path})`
        )
      }
      entries.push({
        ...entry,
        status: "missing",
        issue: "optional_file_missing",
      })
      continue
    }

    entries.push({
      ...entry,
      realPath: fileData.realPath,
      sha256: fileData.sha256,
      text: fileData.text,
      estimatedTokens: estimateRuleTokens(fileData.text),
      status: "ok",
    })
  }

  return {
    version: 1,
    rulesDir: rulesRootReal,
    indexPath: indexResolved.realPath,
    indexDigest,
    entries,
  }
}
