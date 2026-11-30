import fsp from "node:fs/promises"
import {
  loadRuleIndex,
  normalizeLineEndings,
  readRuleFileSafe,
  resolveSafeRulePath,
  sha256Lf,
  type RuleIndex,
  type RuleLayer,
} from "./rule-index"
import {
  ROLE_RULES,
  selectRules,
  type RuleExclusion,
  type RuleFile,
  type RuleSelectionBudget,
  type RuleSelectionResult,
  type RuleTestConfig,
} from "./rule-selection"

export { ROLE_RULES, type RuleFile }

export interface PolicyLayer {
  layer: "global" | "role" | "project" | "task"
  source: string
  sha256: string
  /** Frozen rule text, so the agent gets exactly what was hashed even if the file changes later. */
  text: string
  id?: string
  version?: number | string
  ruleLayer?: RuleLayer
  selectionReason?: string
  estimatedTokens?: number
}

export interface PolicyRuleManifestEntry {
  id: string
  version: number | string
  layer: RuleLayer | "task"
  source: string
  sha256: string
  required: boolean
  selectionReason: string
  estimatedTokens: number
  text: string
}

export interface PolicySnapshot {
  layers: PolicyLayer[]
  sha256: string
  schemaVersion?: 1 | 2
  resolverVersion?: string
  indexDigest?: string
  status?: "ok" | "blocked"
  blockedReason?: string
  ruleManifest?: PolicyRuleManifestEntry[]
  exclusions?: RuleExclusion[]
  budget?: RuleSelectionBudget
  selectionDiagnostics?: RuleSelectionResult["selectionDiagnostics"]
  snapshotText?: string
}

export interface ListedRuleFile {
  file: string
  sha256: string
  roles: string[]
  content?: string
  id?: string
  version?: number | string
  layer?: RuleLayer
  summary?: string
  required?: boolean
  stages?: string[]
}

const PROJECT_KEY = /^[A-Za-z0-9][A-Za-z0-9_-]*$/
const LEGACY_RULE_FILES: RuleFile[] = [
  "global",
  "architecture",
  "coding",
  "testing",
  "security",
  "deployment",
  "browser-qa",
]

function rolesForRulePath(relPath: string, owner?: string): string[] {
  if (relPath === "global.md") return ["*"]
  if (relPath.endsWith(".md") && !relPath.includes("/")) {
    const stem = relPath.slice(0, -3) as RuleFile
    const matched = Object.keys(ROLE_RULES).filter((r) =>
      ROLE_RULES[r].includes(stem)
    )
    if (matched.length > 0) return matched
  }
  return owner ? [owner] : []
}

function toPolicyLayerKind(
  id: string,
  layer: RuleLayer | "task"
): PolicyLayer["layer"] {
  if (id === "core" || layer === "core") {
    return id === "core" ? "global" : "role"
  }
  if (layer === "project") return "project"
  if (layer === "task") return "task"
  return "role"
}

export interface ResolvePolicyInput {
  rulesDir: string
  projectKey?: string | null
  role: string
  taskRules?: string
  stage?: string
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
  budgetTokens?: number
  indexPath?: string
  ruleIndex?: RuleIndex
  useRuleIndex?: boolean
}

/** Order: global -> role rules -> projects/<projectKey>.md (if present) -> task rules. Missing required files throw. */
export async function resolvePolicy(
  input: ResolvePolicyInput
): Promise<PolicySnapshot> {
  if (input.projectKey && !PROJECT_KEY.test(input.projectKey)) {
    throw new Error("Invalid project key for rule lookup")
  }

  const useCatalogue = Boolean(
    input.useRuleIndex ||
      input.ruleIndex ||
      input.indexPath ||
      input.stage !== undefined ||
      input.allowedFiles !== undefined ||
      input.changedFiles !== undefined ||
      input.tags !== undefined ||
      input.productCases !== undefined ||
      input.requiresUi !== undefined ||
      input.touchesBackend !== undefined ||
      input.browserQaRequested !== undefined ||
      input.projectStack !== undefined ||
      input.testConfig !== undefined ||
      input.budgetTokens !== undefined
  )

  if (!useCatalogue) {
    const layers: PolicyLayer[] = []
    const names = ROLE_RULES[input.role] ?? ["global"]
    for (const name of [
      "global",
      ...names.filter((n) => n !== "global"),
    ] as RuleFile[]) {
      const loaded = (await readRuleFileSafe(input.rulesDir, `${name}.md`))!
      layers.push({
        layer: name === "global" ? "global" : "role",
        source: `${name}.md`,
        sha256: loaded.sha256,
        text: loaded.text,
      })
    }
    if (input.projectKey) {
      const rel = `projects/${input.projectKey}.md`
      const projectRule = await readRuleFileSafe(input.rulesDir, rel, {
        optional: true,
      })
      if (projectRule !== null) {
        layers.push({
          layer: "project",
          source: rel,
          sha256: projectRule.sha256,
          text: projectRule.text,
        })
      }
    }
    if (input.taskRules) {
      const taskText = normalizeLineEndings(input.taskRules)
      layers.push({
        layer: "task",
        source: "task",
        sha256: sha256Lf(taskText),
        text: taskText,
      })
    }
    // Hash covers source + per-file hash only; the text is already bound through each layer's sha256.
    return {
      layers,
      sha256: sha256Lf(
        JSON.stringify(
          layers.map((l) => ({
            layer: l.layer,
            source: l.source,
            sha256: l.sha256,
          }))
        )
      ),
    }
  }

  const index =
    input.ruleIndex ??
    (await loadRuleIndex(input.rulesDir, { indexPath: input.indexPath }))

  let projectRuleText: string | null = null
  if (input.projectKey) {
    const rel = `projects/${input.projectKey}.md`
    const projectRule = await readRuleFileSafe(input.rulesDir, rel, {
      optional: true,
    })
    projectRuleText = projectRule?.text ?? null
  }

  const selection = selectRules({
    index,
    role: input.role,
    stage: input.stage,
    projectKey: input.projectKey,
    projectPrefix: input.projectPrefix,
    allowedFiles: input.allowedFiles,
    changedFiles: input.changedFiles,
    tags: input.tags,
    productCases: input.productCases,
    requiresUi: input.requiresUi,
    touchesBackend: input.touchesBackend,
    browserQaRequested: input.browserQaRequested,
    projectStack: input.projectStack,
    testConfig: input.testConfig,
    projectRuleText,
    taskRules: input.taskRules,
    budgetTokens: input.budgetTokens,
  })

  const layers: PolicyLayer[] = selection.selected.map((entry) => ({
    layer: toPolicyLayerKind(entry.id, entry.layer),
    source: entry.source,
    sha256: entry.sha256,
    text: entry.text,
    id: entry.id,
    version: entry.version,
    ...(entry.layer !== "task" ? { ruleLayer: entry.layer } : {}),
    selectionReason: entry.selectionReason,
    estimatedTokens: entry.estimatedTokens,
  }))

  return {
    layers,
    sha256: selection.policyDigest,
    schemaVersion: 2,
    resolverVersion: selection.resolverVersion,
    indexDigest: selection.indexDigest,
    status: selection.status,
    ...(selection.blockedReason
      ? { blockedReason: selection.blockedReason }
      : {}),
    ruleManifest: selection.selected.map((entry) => ({
      id: entry.id,
      version: entry.version,
      layer: entry.layer,
      source: entry.source,
      sha256: entry.sha256,
      required: entry.required,
      selectionReason: entry.selectionReason,
      estimatedTokens: entry.estimatedTokens,
      text: entry.text,
    })),
    exclusions: selection.exclusions,
    budget: selection.budget,
    selectionDiagnostics: selection.selectionDiagnostics,
    snapshotText: selection.snapshotText,
  }
}

/** Rule files with their hash and the roles that use them (for the admin page). Reads index catalogue when present without exposing other projects. */
export async function listRuleFiles(
  rulesDir: string,
  options?: { includeContent?: boolean; projectKey?: string | null }
): Promise<ListedRuleFile[]> {
  if (options?.projectKey && !PROJECT_KEY.test(options.projectKey)) {
    throw new Error("Invalid project key for rule lookup")
  }

  const out: ListedRuleFile[] = []
  const indexResolved = await resolveSafeRulePath(rulesDir, "index.yaml")

  if (indexResolved) {
    const index = await loadRuleIndex(rulesDir)
    for (const entry of index.entries) {
      if (entry.layer === "project" || entry.path.startsWith("projects/")) {
        continue
      }
      if (entry.status !== "ok" || entry.sha256 === undefined) {
        continue
      }
      out.push({
        file: entry.path,
        sha256: entry.sha256,
        roles: rolesForRulePath(entry.path, entry.owner),
        id: entry.id,
        version: entry.version,
        layer: entry.layer,
        summary: entry.summary,
        required: entry.required,
        ...(entry.stages ? { stages: entry.stages } : {}),
        ...(options?.includeContent ? { content: entry.text! } : {}),
      })
    }
  } else {
    // Fallback for legacy rulesDir fixtures without index.yaml
    await fsp.realpath(rulesDir)
    for (const name of LEGACY_RULE_FILES) {
      const loaded = (await readRuleFileSafe(rulesDir, `${name}.md`))!
      const rel = `${name}.md`
      out.push({
        file: rel,
        sha256: loaded.sha256,
        roles: rolesForRulePath(rel),
        ...(options?.includeContent ? { content: loaded.text } : {}),
      })
    }
  }

  if (options?.projectKey) {
    const rel = `projects/${options.projectKey}.md`
    const projectRule = await readRuleFileSafe(rulesDir, rel, {
      optional: true,
    })
    if (projectRule) {
      out.push({
        file: rel,
        sha256: projectRule.sha256,
        roles: [],
        layer: "project",
        ...(options.includeContent ? { content: projectRule.text } : {}),
      })
    }
  }

  return out
}

function stripTextRecursive(value: unknown, seen: WeakSet<object>): unknown {
  if (value === null || typeof value !== "object") return value
  if (seen.has(value)) return undefined
  seen.add(value)

  if (Array.isArray(value)) {
    return value.map((item) => stripTextRecursive(item, seen))
  }

  const out: Record<string, unknown> = {}
  for (const [key, val] of Object.entries(value)) {
    if (key === "text" || key === "snapshotText") continue
    out[key] = stripTextRecursive(val, seen)
  }
  return out
}

/** Recursively strip rule text fields from a run policy snapshot; keep metadata, source and sha256. */
export function summarizePolicySnapshot(policySnapshot: unknown) {
  if (!policySnapshot || typeof policySnapshot !== "object") {
    return policySnapshot
  }
  const summary = stripTextRecursive(
    policySnapshot,
    new WeakSet<object>()
  ) as Record<string, unknown>
  if (!("layers" in summary) || !Array.isArray(summary.layers)) {
    summary.layers = []
  }
  return summary
}
