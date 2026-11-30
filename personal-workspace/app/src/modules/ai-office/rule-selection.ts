import {
  assertNonCollidingRuleId,
  estimateRuleTokens,
  normalizeLineEndings,
  sha256Lf,
  type LoadedRuleEntry,
  type RuleIndex,
  type RuleLayer,
} from "./rule-index"

export type RuleFile =
  | "global"
  | "architecture"
  | "coding"
  | "testing"
  | "security"
  | "deployment"
  | "browser-qa"

/** Rule files per role; `global` always comes first. Roles not listed get global only. */
export const ROLE_RULES: Record<string, RuleFile[]> = {
  "system-architect": ["global", "architecture"],
  developer: ["global", "coding", "testing"],
  "qa-engineer": ["global", "testing"],
  auditor: ["global", "security"],
  "release-manager": ["global", "deployment"],
  "release-reviewer": ["global", "testing"],
  "browser-qa-engineer": ["global", "browser-qa"],
}

export const RULE_RESOLVER_VERSION = "2.0.0"
export const DEFAULT_RULE_BUDGET_TOKENS = 4000

const LAYER_ORDER: Record<RuleLayer, number> = {
  core: 0,
  workflow: 1,
  stack: 2,
  syntax: 3,
  test: 4,
  case: 5,
  project: 6,
}

const DEFAULT_UNIT_TEST_GLOBS = ["**/*.test.ts", "**/*.test.tsx"]
const DEFAULT_E2E_TEST_GLOBS = ["tests/e2e/**", "**/*.spec.ts"]
const AMBIGUOUS_BACKEND_PATH_GLOBS = new Set([
  "**/*.test.ts",
  "**/*.ts",
  "**/*.mts",
  "**/*.cts",
  "app/src/modules/**",
])
const UNAMBIGUOUS_BACKEND_PATH_GLOBS = [
  "app/src/app/api/**",
  "app/src/server/**",
  "app/prisma/**",
  "app/worker/**",
]
const BACKEND_TAGS = new Set([
  "backend",
  "api",
  "database",
  "prisma",
  "postgres",
  "workers",
  "worker",
  "queue",
])
const FRONTEND_ONLY_TAGS = new Set(["frontend", "ui", "react", "nextjs"])

export interface RuleTestConfig {
  unitTestGlobs?: string[]
  e2eTestGlobs?: string[]
}

export interface RuleSelectionInput {
  index: RuleIndex
  role: string
  stage?: string
  projectKey?: string | null
  projectPrefix?: string | null
  allowedFiles?: string[]
  changedFiles?: string[]
  tags?: string[]
  productCases?: string[]
  requiresUi?: boolean
  touchesBackend?: boolean
  browserQaRequested?: boolean
  projectStack?: string[]
  testConfig?: RuleTestConfig
  projectRuleText?: string | null
  taskRules?: string
  budgetTokens?: number
}

export interface SelectedRule {
  id: string
  version: number | string
  layer: RuleLayer | "task"
  source: string
  sha256: string
  required: boolean
  priority: number
  owner?: string
  selectionReason: string
  matchedBy: string[]
  estimatedTokens: number
  text: string
}

export interface RuleExclusion {
  id: string
  layer: RuleLayer
  source: string
  required: boolean
  reason: string
  detail: string
}

export interface RuleSelectionBudget {
  limitTokens: number
  usedTokens: number
  requiredTokens: number
  optionalTokens: number
  estimateMethod: "chars_div_4_ceil"
  estimated: true
  exceeded: boolean
  blockedReason?: string
  droppedOptionalIds: string[]
}

export interface RuleSelectionResult {
  status: "ok" | "blocked"
  ok: boolean
  blockedReason?: string
  resolverVersion: string
  indexDigest: string
  policyDigest: string
  role: string
  stage?: string
  normalizedScope: {
    projectPrefix: string | null
    allowedFiles: string[]
    changedFiles: string[]
  }
  selected: SelectedRule[]
  exclusions: RuleExclusion[]
  budget: RuleSelectionBudget
  selectionDiagnostics: {
    roleBaselineIds: string[]
    inferredTags: string[]
    explicitTags: string[]
    productCases: string[]
    missingMetadata: boolean
    ambiguousPaths: string[]
    conflicts: string[]
  }
  snapshotText: string
}

function normalizeSlashes(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/^\/+/, "")
    .replace(/\/{2,}/g, "/")
}

export function normalizeProjectPrefix(prefix?: string | null): string | null {
  if (!prefix) return null
  const clean = normalizeSlashes(prefix).replace(/\/+$/, "")
  return clean.length > 0 ? clean : null
}

export function normalizeScopePath(
  rawPath: string,
  projectPrefix?: string | null
): string | null {
  const clean = normalizeSlashes(rawPath)
  if (!clean) return null
  const isDir = clean.endsWith("/")
  const withoutTrailing = isDir ? clean.slice(0, -1) : clean
  const prefix = normalizeProjectPrefix(projectPrefix)

  let normalized = withoutTrailing
  if (prefix) {
    if (normalized === prefix) {
      return isDir ? "." : null
    }
    if (normalized.startsWith(`${prefix}/`)) {
      normalized = normalized.slice(prefix.length + 1)
    }
  }

  if (!normalized) return null
  return isDir ? `${normalized}/` : normalized
}

export function normalizeScopePaths(
  paths?: string[],
  projectPrefix?: string | null
): string[] {
  if (!paths?.length) return []
  const out = new Set<string>()
  for (const raw of paths) {
    const normalized = normalizeScopePath(raw, projectPrefix)
    if (normalized) out.add(normalized)
  }
  return Array.from(out).sort((a, b) => a.localeCompare(b))
}

function globToRegExp(glob: string): RegExp {
  const clean = normalizeSlashes(glob)
  let regex = "^"
  let i = 0

  while (i < clean.length) {
    if (clean.startsWith("**/", i)) {
      regex += "(?:.+/)?"
      i += 3
      continue
    }
    if (clean.startsWith("/**", i) && i + 3 === clean.length) {
      regex += "(?:/.*)?"
      i += 3
      continue
    }
    if (clean.startsWith("**", i)) {
      regex += ".*"
      i += 2
      continue
    }
    const ch = clean[i]
    if (ch === "*") {
      regex += "[^/]*"
    } else if (ch === "?") {
      regex += "[^/]"
    } else if (".+^${}()|[]\\".includes(ch)) {
      regex += `\\${ch}`
    } else {
      regex += ch
    }
    i += 1
  }

  regex += "$"
  return new RegExp(regex)
}

export function matchScopeGlob(pattern: string, targetPath: string): boolean {
  const cleanPattern = normalizeSlashes(pattern)
  const cleanTarget = normalizeSlashes(targetPath)
  if (!cleanPattern || !cleanTarget) return false

  if (cleanTarget.endsWith("/")) {
    const dir = cleanTarget.slice(0, -1)
    if (cleanPattern.endsWith("/**")) {
      const prefix = cleanPattern.slice(0, -3)
      return dir === prefix || dir.startsWith(`${prefix}/`)
    }
    if (cleanPattern.endsWith("/")) {
      const prefix = cleanPattern.slice(0, -1)
      return dir === prefix || dir.startsWith(`${prefix}/`)
    }
    return false
  }

  return globToRegExp(cleanPattern).test(cleanTarget)
}

function dedupeLower(values?: string[]): string[] {
  if (!values?.length) return []
  const seen = new Set<string>()
  for (const v of values) {
    const clean = v.trim().toLowerCase()
    if (clean) seen.add(clean)
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b))
}

function anyPathMatches(globs: string[], paths: string[]): string[] {
  const matched: string[] = []
  for (const p of paths) {
    if (globs.some((g) => matchScopeGlob(g, p))) {
      matched.push(p)
    }
  }
  return matched
}

function isTsLikeTestPath(p: string, unitTestGlobs: string[]): boolean {
  return (
    p.endsWith(".test.ts") ||
    p.endsWith(".test.tsx") ||
    unitTestGlobs.some((g) => matchScopeGlob(g, p))
  )
}

function isGenericTsPath(p: string): boolean {
  return (
    (p.endsWith(".ts") || p.endsWith(".mts") || p.endsWith(".cts")) &&
    !p.endsWith(".spec.ts")
  )
}

function collectEntryMatchMetadata(entry: LoadedRuleEntry) {
  const entryTags = new Set<string>()
  const entryPathGlobs: string[] = []
  for (const clause of entry.match?.any ?? []) {
    for (const tag of clause.tags ?? []) entryTags.add(tag.toLowerCase())
    for (const glob of clause.paths ?? []) entryPathGlobs.push(normalizeSlashes(glob))
  }
  const hasBackendTags = Array.from(entryTags).some((t) => BACKEND_TAGS.has(t))
  const hasFrontendTags = Array.from(entryTags).some((t) =>
    FRONTEND_ONLY_TAGS.has(t)
  )
  const isBackendScopedEntry = hasBackendTags && !hasFrontendTags
  const isE2eScopedEntry =
    entryPathGlobs.some(
      (g) => g === "tests/e2e/**" || g.endsWith(".spec.ts")
    ) &&
    !entryPathGlobs.some(
      (g) => g === "**/*.test.tsx" || g === "**/*.test.ts"
    )
  return { entryTags, entryPathGlobs, isBackendScopedEntry, isE2eScopedEntry }
}

export function selectRules(input: RuleSelectionInput): RuleSelectionResult {
  const budgetTokens = input.budgetTokens ?? DEFAULT_RULE_BUDGET_TOKENS
  if (budgetTokens <= 0 || !Number.isFinite(budgetTokens)) {
    throw new Error(`Invalid rule budgetTokens: ${budgetTokens}`)
  }

  const seenIds = new Set<string>()
  const seenPaths = new Set<string>()
  for (const entry of input.index.entries) {
    assertNonCollidingRuleId(entry.id)
    if (seenIds.has(entry.id)) {
      throw new Error(`Duplicate rule id in rule index: ${entry.id}`)
    }
    seenIds.add(entry.id)
    if (seenPaths.has(entry.path)) {
      throw new Error(`Duplicate rule path in rule index: ${entry.path}`)
    }
    seenPaths.add(entry.path)
  }

  const normalizedPrefix = normalizeProjectPrefix(input.projectPrefix)
  const allowedFiles = normalizeScopePaths(input.allowedFiles, normalizedPrefix)
  const changedFiles = normalizeScopePaths(input.changedFiles, normalizedPrefix)
  const scopePaths = Array.from(new Set([...allowedFiles, ...changedFiles])).sort(
    (a, b) => a.localeCompare(b)
  )

  const unitTestGlobs =
    input.testConfig?.unitTestGlobs ?? DEFAULT_UNIT_TEST_GLOBS
  const e2eTestGlobs = input.testConfig?.e2eTestGlobs ?? DEFAULT_E2E_TEST_GLOBS

  const explicitTags = dedupeLower(input.tags)
  const explicitTagSet = new Set(explicitTags)
  const productCases = dedupeLower(input.productCases)
  const productCaseSet = new Set(productCases)

  const inferredTagSet = new Set<string>()
  for (const item of dedupeLower(input.projectStack)) {
    inferredTagSet.add(item)
  }
  if (input.requiresUi === true) {
    inferredTagSet.add("ui")
    inferredTagSet.add("frontend")
  }
  if (input.touchesBackend === true) {
    inferredTagSet.add("backend")
  }
  const inferredTags = Array.from(inferredTagSet)
    .filter((t) => !explicitTagSet.has(t))
    .sort((a, b) => a.localeCompare(b))
  const effectiveTagSet = new Set([...explicitTags, ...inferredTags])

  const hasExplicitBackendTag = explicitTags.some((t) => BACKEND_TAGS.has(t))
  const hasFrontendTag =
    explicitTags.some((t) => FRONTEND_ONLY_TAGS.has(t)) ||
    input.requiresUi === true

  const hasUnambiguousBackendPath =
    anyPathMatches(UNAMBIGUOUS_BACKEND_PATH_GLOBS, scopePaths).length > 0
  const hasE2ePath = anyPathMatches(e2eTestGlobs, scopePaths).length > 0
  const hasBrowserQaTag = explicitTagSet.has("browser-qa")

  const hasExplicitBackendEvidence =
    input.touchesBackend === true ||
    hasExplicitBackendTag ||
    hasUnambiguousBackendPath

  const hasBrowserQaEvidence =
    input.browserQaRequested === true || hasBrowserQaTag || hasE2ePath

  const ambiguousPaths = new Set<string>()
  for (const p of scopePaths) {
    if (
      p.endsWith(".test.tsx") &&
      !hasBrowserQaEvidence &&
      input.stage !== "browser-qa"
    ) {
      ambiguousPaths.add(p)
    } else if (
      (p.endsWith(".test.ts") || isGenericTsPath(p)) &&
      !hasExplicitBackendEvidence &&
      (isTsLikeTestPath(p, unitTestGlobs) || !hasFrontendTag)
    ) {
      ambiguousPaths.add(p)
    }
  }

  const roleFiles = ROLE_RULES[input.role] ?? ["global"]
  const byPath = new Map<string, LoadedRuleEntry>()
  for (const entry of input.index.entries) {
    byPath.set(entry.path, entry)
  }

  const baselineEntries: LoadedRuleEntry[] = []
  for (const rf of roleFiles) {
    const filePath = `${rf}.md`
    const entry = byPath.get(filePath)
    if (!entry) {
      throw new Error(
        `Missing required baseline rule for role ${input.role}: ${filePath}`
      )
    }
    if (entry.status !== "ok" || entry.text === undefined || !entry.sha256) {
      throw new Error(
        `Required baseline rule unreadable: ${entry.id} (${entry.path})`
      )
    }
    baselineEntries.push(entry)
  }

  const baselineIds = new Set(baselineEntries.map((e) => e.id))
  const coreEntry =
    input.index.entries.find((e) => e.id === "core") ??
    byPath.get("global.md") ??
    null
  if (
    !coreEntry ||
    coreEntry.status !== "ok" ||
    coreEntry.text === undefined ||
    !coreEntry.sha256
  ) {
    throw new Error("Required core rule is missing or unreadable")
  }

  const corePriority = coreEntry.priority
  for (const entry of input.index.entries) {
    if (
      entry.id !== coreEntry.id &&
      entry.required &&
      entry.priority >= corePriority
    ) {
      throw new Error(
        `Required rule conflict: '${entry.id}' priority (${entry.priority}) cannot be >= core priority (${corePriority})`
      )
    }
  }

  const conflicts: string[] = []
  const exclusions: RuleExclusion[] = []
  const matchedEntries = new Map<
    string,
    { entry: LoadedRuleEntry; reasons: string[]; matchedBy: string[] }
  >()

  function recordMatch(
    entry: LoadedRuleEntry,
    reason: string,
    matchedToken: string
  ) {
    if (entry.status !== "ok" || entry.text === undefined || !entry.sha256) {
      if (entry.required) {
        throw new Error(
          `Required rule unreadable: ${entry.id} (${entry.path})`
        )
      }
      exclusions.push({
        id: entry.id,
        layer: entry.layer,
        source: entry.path,
        required: false,
        reason: "optional_file_missing",
        detail: entry.issue ?? `Optional rule file missing: ${entry.path}`,
      })
      return
    }
    if (entry.layer !== "core" && entry.priority >= corePriority) {
      conflicts.push(`priority_clamped_below_core:${entry.id}`)
    }
    const existing = matchedEntries.get(entry.id)
    if (existing) {
      if (!existing.reasons.includes(reason)) existing.reasons.push(reason)
      if (!existing.matchedBy.includes(matchedToken)) {
        existing.matchedBy.push(matchedToken)
      }
      return
    }
    matchedEntries.set(entry.id, {
      entry,
      reasons: [reason],
      matchedBy: [matchedToken],
    })
  }

  // Always include core and ROLE_RULES baseline first.
  recordMatch(coreEntry, "always_core", "always")
  for (const base of baselineEntries) {
    if (base.id !== coreEntry.id) {
      recordMatch(base, `role_baseline:${input.role}`, `role:${input.role}`)
    }
  }

  // Evaluate catalogue rules when stage or task context is provided.
  for (const entry of input.index.entries) {
    if (entry.id === coreEntry.id || baselineIds.has(entry.id)) {
      if (
        entry.stages &&
        input.stage &&
        entry.stages.includes(input.stage) &&
        matchedEntries.has(entry.id)
      ) {
        recordMatch(entry, `stage:${input.stage}`, `stage:${input.stage}`)
      }
      continue
    }

    if (entry.always) {
      recordMatch(entry, "always", "always")
      continue
    }

    if (!input.stage) {
      continue
    }

    if (entry.stages && !entry.stages.includes(input.stage)) {
      exclusions.push({
        id: entry.id,
        layer: entry.layer,
        source: entry.path,
        required: entry.required,
        reason: "stage_mismatch",
        detail: `Stage '${input.stage}' not in [${entry.stages.join(", ")}]`,
      })
      continue
    }

    if (!entry.match) {
      recordMatch(entry, `stage:${input.stage}`, `stage:${input.stage}`)
      continue
    }

    const { entryTags, isBackendScopedEntry, isE2eScopedEntry } =
      collectEntryMatchMetadata(entry)
    const entryTagMatchesExplicit = Array.from(entryTags).some((t) =>
      explicitTagSet.has(t)
    )
    const entryCanUseAmbiguousBackendPaths =
      input.touchesBackend === true ||
      entryTagMatchesExplicit ||
      hasUnambiguousBackendPath

    const matchHits: string[] = []
    let blockedByAmbiguousBackend = false
    let blockedByAmbiguousUnitTsx = false

    for (const clause of entry.match.any) {
      const clauseHits: string[] = []
      let clauseMatches = true

      if (clause.tags?.length) {
        const hitTags = clause.tags.filter((t) =>
          effectiveTagSet.has(t.toLowerCase())
        )
        if (hitTags.length === 0) clauseMatches = false
        else clauseHits.push(...hitTags.map((t) => `tag:${t}`))
      }

      if (clauseMatches && clause.productCases?.length) {
        const hitCases = clause.productCases.filter((c) =>
          productCaseSet.has(c.toLowerCase())
        )
        if (hitCases.length === 0) clauseMatches = false
        else clauseHits.push(...hitCases.map((c) => `productCase:${c}`))
      }

      if (clauseMatches && clause.paths?.length) {
        let effectiveGlobs = clause.paths
        if (isBackendScopedEntry && !entryCanUseAmbiguousBackendPaths) {
          const filtered = clause.paths.filter(
            (g) => !AMBIGUOUS_BACKEND_PATH_GLOBS.has(normalizeSlashes(g))
          )
          if (
            filtered.length < clause.paths.length &&
            anyPathMatches(clause.paths, scopePaths).length > 0 &&
            anyPathMatches(filtered, scopePaths).length === 0
          ) {
            blockedByAmbiguousBackend = true
          }
          effectiveGlobs = filtered
        }

        let candidatePaths = scopePaths
        if (
          isE2eScopedEntry &&
          input.stage !== "browser-qa" &&
          !hasBrowserQaEvidence
        ) {
          const nonUnitTsxPaths = scopePaths.filter(
            (p) =>
              !(
                p.endsWith(".test.tsx") &&
                isTsLikeTestPath(p, unitTestGlobs) &&
                !anyPathMatches(e2eTestGlobs, [p]).length
              )
          )
          if (
            nonUnitTsxPaths.length < scopePaths.length &&
            anyPathMatches(effectiveGlobs, scopePaths).length > 0 &&
            anyPathMatches(effectiveGlobs, nonUnitTsxPaths).length === 0
          ) {
            blockedByAmbiguousUnitTsx = true
          }
          candidatePaths = nonUnitTsxPaths
        }

        const hitPaths = anyPathMatches(effectiveGlobs, candidatePaths)
        if (hitPaths.length === 0) clauseMatches = false
        else clauseHits.push(...hitPaths.map((p) => `path:${p}`))
      }

      if (clauseMatches && clauseHits.length > 0) {
        matchHits.push(...clauseHits)
      }
    }

    if (matchHits.length === 0) {
      let reason = "match_criteria_not_met"
      let detail = "No tags, productCases, or scope paths matched rule criteria"
      if (blockedByAmbiguousBackend) {
        reason =
          input.touchesBackend === false
            ? "frontend_only_scope_excludes_backend"
            : "ambiguous_ts_without_backend_metadata"
        detail =
          input.touchesBackend === false
            ? "Frontend-only scope (touchesBackend=false) excludes ambiguous backend/module paths"
            : "Ambiguous .ts/.test.ts or modules/** path without explicit backend evidence (touchesBackend=true, api/server/prisma/worker path, or matching tag)"
      } else if (blockedByAmbiguousUnitTsx) {
        reason = "ambiguous_tsx_without_browser_qa_evidence"
        detail =
          "Vitest .test.tsx path does not establish browser E2E scope without browser-qa stage, tag, browserQaRequested, or E2E spec path"
      }
      exclusions.push({
        id: entry.id,
        layer: entry.layer,
        source: entry.path,
        required: entry.required,
        reason,
        detail,
      })
      continue
    }

    recordMatch(
      entry,
      `stage:${input.stage} (${matchHits.join(", ")})`,
      `stage:${input.stage}`
    )
    for (const token of matchHits) {
      recordMatch(
        entry,
        `stage:${input.stage} (${matchHits.join(", ")})`,
        token
      )
    }
  }

  // Deterministic tier sorting:
  // Tier 0: core (id === "core")
  // Tier 1: other layer === "core"
  // Tier 2: ROLE_RULES baseline in ROLE_RULES order
  // Tier 3: Extended catalogue sorted by layer order, -priority, id
  const roleOrder = new Map<string, number>()
  baselineEntries.forEach((e, idx) => {
    roleOrder.set(e.id, idx)
  })

  const orderedEntries = Array.from(matchedEntries.values()).sort((a, b) => {
    const aTier =
      a.entry.id === "core"
        ? 0
        : a.entry.layer === "core"
          ? 1
          : roleOrder.has(a.entry.id)
            ? 2
            : 3
    const bTier =
      b.entry.id === "core"
        ? 0
        : b.entry.layer === "core"
          ? 1
          : roleOrder.has(b.entry.id)
            ? 2
            : 3
    if (aTier !== bTier) return aTier - bTier

    if (aTier === 2) {
      return (roleOrder.get(a.entry.id) ?? 0) - (roleOrder.get(b.entry.id) ?? 0)
    }

    const layerDiff = LAYER_ORDER[a.entry.layer] - LAYER_ORDER[b.entry.layer]
    if (layerDiff !== 0) return layerDiff

    const priorityDiff = b.entry.priority - a.entry.priority
    if (priorityDiff !== 0) return priorityDiff

    return a.entry.id.localeCompare(b.entry.id)
  })

  const catalogueRequired: SelectedRule[] = []
  const optionalCandidates: SelectedRule[] = []

  for (const { entry, reasons, matchedBy } of orderedEntries) {
    const text = normalizeLineEndings(entry.text!)
    const isBaseline = entry.id === "core" || baselineIds.has(entry.id)
    const isRequired = isBaseline || entry.required
    const item: SelectedRule = {
      id: entry.id,
      version: entry.version,
      layer: entry.layer,
      source: entry.path,
      sha256: entry.sha256!,
      required: isRequired,
      priority: entry.priority,
      ...(entry.owner ? { owner: entry.owner } : {}),
      selectionReason: reasons.join("; "),
      matchedBy,
      estimatedTokens: entry.estimatedTokens ?? estimateRuleTokens(text),
      text,
    }
    if (isRequired) catalogueRequired.push(item)
    else optionalCandidates.push(item)
  }

  let inlineProjectRule: SelectedRule | null = null
  if (input.projectRuleText !== null && input.projectRuleText !== undefined) {
    const text = normalizeLineEndings(input.projectRuleText)
    const projectSource = input.projectKey
      ? `projects/${input.projectKey}.md`
      : "project"
    inlineProjectRule = {
      id: input.projectKey ? `project-${input.projectKey}` : "project",
      version: 1,
      layer: "project",
      source: projectSource,
      sha256: sha256Lf(text),
      required: true,
      priority: 10,
      selectionReason: "project_additive_rule",
      matchedBy: [`project:${input.projectKey ?? "inline"}`],
      estimatedTokens: estimateRuleTokens(text),
      text,
    }
  }

  let inlineTaskRule: SelectedRule | null = null
  if (input.taskRules) {
    const text = normalizeLineEndings(input.taskRules)
    inlineTaskRule = {
      id: "task-rules",
      version: 1,
      layer: "task",
      source: "task",
      sha256: sha256Lf(text),
      required: true,
      priority: 0,
      selectionReason: "task_additive_rule",
      matchedBy: ["task:inline"],
      estimatedTokens: estimateRuleTokens(text),
      text,
    }
  }

  const requiredTokens =
    catalogueRequired.reduce((sum, r) => sum + r.estimatedTokens, 0) +
    (inlineProjectRule?.estimatedTokens ?? 0) +
    (inlineTaskRule?.estimatedTokens ?? 0)

  const droppedOptionalIds: string[] = []
  const keptOptional: SelectedRule[] = []
  let optionalTokens = 0

  if (requiredTokens > budgetTokens) {
    for (const opt of optionalCandidates) {
      droppedOptionalIds.push(opt.id)
      exclusions.push({
        id: opt.id,
        layer: opt.layer as RuleLayer,
        source: opt.source,
        required: false,
        reason: "budget_exceeded_by_required",
        detail: `Required rules (${requiredTokens} est. tokens) exceed budget (${budgetTokens})`,
      })
    }
  } else {
    for (const opt of optionalCandidates) {
      if (requiredTokens + optionalTokens + opt.estimatedTokens <= budgetTokens) {
        keptOptional.push(opt)
        optionalTokens += opt.estimatedTokens
      } else {
        droppedOptionalIds.push(opt.id)
        exclusions.push({
          id: opt.id,
          layer: opt.layer as RuleLayer,
          source: opt.source,
          required: false,
          reason: "budget_exceeded",
          detail: `Adding '${opt.id}' (${opt.estimatedTokens} est. tokens) exceeds budget (${budgetTokens})`,
        })
      }
    }
  }

  // Merge required and kept optional back in their deterministic order, then inline project/task rules.
  const keptOptionalSet = new Set(keptOptional.map((o) => o.id))
  const finalSelected: SelectedRule[] = []
  const requiredById = new Map(catalogueRequired.map((r) => [r.id, r]))
  const optionalById = new Map(keptOptional.map((o) => [o.id, o]))

  for (const { entry } of orderedEntries) {
    const req = requiredById.get(entry.id)
    if (req) {
      finalSelected.push(req)
      continue
    }
    if (keptOptionalSet.has(entry.id)) {
      finalSelected.push(optionalById.get(entry.id)!)
    }
  }
  if (inlineProjectRule) finalSelected.push(inlineProjectRule)
  if (inlineTaskRule) finalSelected.push(inlineTaskRule)

  const usedTokens = requiredTokens + optionalTokens
  const exceeded = requiredTokens > budgetTokens
  const blockedReason = exceeded
    ? `Required rules (${requiredTokens} estimated tokens) exceed budget (${budgetTokens}); split task instead of truncating required rules`
    : undefined

  const policyDigest = sha256Lf(
    JSON.stringify({
      resolverVersion: RULE_RESOLVER_VERSION,
      indexDigest: input.index.indexDigest,
      rules: finalSelected.map((r) => ({
        id: r.id,
        version: r.version,
        layer: r.layer,
        source: r.source,
        sha256: r.sha256,
      })),
    })
  )

  const snapshotText = finalSelected
    .map((r) => `## [${r.id}] (${r.source})\n\n${r.text}`)
    .join("\n\n---\n\n")

  const missingMetadata =
    explicitTags.length === 0 &&
    productCases.length === 0 &&
    scopePaths.length === 0 &&
    inferredTags.length === 0

  return {
    status: exceeded ? "blocked" : "ok",
    ok: !exceeded,
    ...(blockedReason ? { blockedReason } : {}),
    resolverVersion: RULE_RESOLVER_VERSION,
    indexDigest: input.index.indexDigest,
    policyDigest,
    role: input.role,
    ...(input.stage ? { stage: input.stage } : {}),
    normalizedScope: {
      projectPrefix: normalizedPrefix,
      allowedFiles,
      changedFiles,
    },
    selected: finalSelected,
    exclusions,
    budget: {
      limitTokens: budgetTokens,
      usedTokens,
      requiredTokens,
      optionalTokens,
      estimateMethod: "chars_div_4_ceil",
      estimated: true,
      exceeded,
      ...(blockedReason ? { blockedReason } : {}),
      droppedOptionalIds,
    },
    selectionDiagnostics: {
      roleBaselineIds: baselineEntries.map((e) => e.id),
      inferredTags,
      explicitTags,
      productCases,
      missingMetadata,
      ambiguousPaths: Array.from(ambiguousPaths).sort((a, b) =>
        a.localeCompare(b)
      ),
      conflicts,
    },
    snapshotText,
  }
}
