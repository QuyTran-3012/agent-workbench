import fsp from "node:fs/promises"
import path from "node:path"
import { loadRuleIndex, readRuleFileSafe, sha256Lf, estimateRuleTokens, type RuleIndex } from "./rule-index"
import { selectRules, type RuleSelectionInput, type RuleSelectionResult, type SelectedRule } from "./rule-selection"
import { nodeMemoryFs } from "./project-memory"
import type { MemoryFs, MemoryManifest } from "./project-memory-contract"
import { freezeMemorySnapshot, memoryDelta } from "./project-memory-runtime"
import type { ResolvedSkill } from "./skills"
import type { HostCommandRunner } from "./process"

export type RulesMode = "off" | "shadow" | "on"
export type MemoryMode = "off" | "on"

/** Independent of selective rerun; rollout must opt in explicitly. */
export function resolveRulesMode(value = process.env.AI_OFFICE_RULES_MODE): RulesMode {
  return value === "on" || value === "shadow" ? value : "off"
}

/** Independent of rules mode; default off, anything other than "on" resolves to "off". */
export function resolveMemoryMode(value = process.env.AI_OFFICE_MEMORY_MODE): MemoryMode {
  return value === "on" ? "on" : "off"
}

/** Delimits provided project memory entries for stage prompts without instructing disk reads. */
export function formatProjectMemoryPromptBlock(promptBlock?: string): string {
  if (!promptBlock || !promptBlock.trim()) return ""
  return [
    "## Project memory",
    "The following project memory entries are provided for context (do not read memory files directly from disk):",
    promptBlock,
  ].join("\n\n")
}

type SelectionMetadata = Pick<RuleSelectionInput,
  "projectKey" | "projectPrefix" | "allowedFiles" | "tags" | "productCases" |
  "requiresUi" | "touchesBackend" | "browserQaRequested" | "projectStack">

export interface RunContext {
  schemaVersion: 1 | 2
  verification: "unverified" | "hash-verified"
  delivery: "selected" | "provided"
  mode: RulesMode
  projectId: string
  taskId?: string
  requestId?: string
  taskRunId?: string
  agentRunId?: string
  baseCommit: string | null
  inputTreeHash: string | null
  resolverVersion?: string
  indexDigest?: string
  /** Frozen catalogue permits additional applicability after diff without rereading source. */
  catalogue?: RuleIndex
  metadata: SelectionMetadata
  projectRule?: { text: string } | null
  stages: Record<string, RuleSelectionResult>
  ruleManifest: SelectedRule[]
  permissionSnapshot: {
    allowedFiles: string[]
    enforcementMode: "prompt-only"
    reason: string
  }
  selectionDiagnostics: string[]
  contextEstimate: { estimated: true; estimateMethod: "chars_div_4_ceil"; rulesTokens: number }
  delta?: { sourceRunId?: string; added: string[]; removed: string[]; changed: string[] }
  memoryMode?: MemoryMode
  memoryManifest?: MemoryManifest
  memoryDigest?: string
  memoryPromptBlock?: string
  memoryDelta?: { sourceRunId?: string; added: string[]; removed: string[]; changed: string[] }
}

/** Artifact metadata only; frozen rule bytes remain in the private run snapshot. */
export function buildRulesManifest(context: RunContext, input: {
  stage: string
  role: string
  agentRunId: string
  taskRunId?: string
  baseCommit?: string | null
  inputTreeHash?: string | null
  selection?: RuleSelectionResult | null
  legacyPolicyDigest?: string
}) {
  const selection = input.selection ?? context.stages[input.stage]
  return {
    schemaVersion: context.schemaVersion,
    verification: context.verification,
    mode: context.mode,
    projectId: context.projectId,
    taskId: context.taskId,
    requestId: context.requestId,
    taskRunId: input.taskRunId ?? context.taskRunId,
    agentRunId: input.agentRunId,
    stage: input.stage,
    role: input.role,
    baseCommit: input.baseCommit ?? context.baseCommit,
    inputTreeHash: input.inputTreeHash ?? context.inputTreeHash,
    resolverVersion: context.resolverVersion,
    indexDigest: context.indexDigest,
    policyDigest: input.selection?.policyDigest ?? input.legacyPolicyDigest,
    ruleManifest: (selection?.selected ?? []).map((rule) => ({
      id: rule.id, version: rule.version, sha256: rule.sha256, source: rule.source,
      selectionReason: rule.selectionReason,
    })),
    delta: context.delta,
    delivery: "provided",
    rulesDelivery: input.selection ? "selected-inline" : "legacy-inline",
  }
}

export async function readContextRevision(cwd: string, run: HostCommandRunner) {
  const read = async (args: string[]) => {
    const result = await run("git", args, { cwd })
    if (result.exitCode !== 0 || !/^[a-f0-9]{40,64}$/.test(result.stdout.trim())) {
      throw new Error(`Cannot bind rules context revision: git ${args.join(" ")}`)
    }
    return result.stdout.trim()
  }
  const prefix = await run("git", ["rev-parse", "--show-prefix"], { cwd })
  if (prefix.exitCode !== 0) throw new Error("Cannot bind project prefix")
  return { baseCommit: await read(["rev-parse", "HEAD"]), inputTreeHash: await read(["rev-parse", "HEAD^{tree}"]), projectPrefix: prefix.stdout.trim().replace(/\/$/, "") }
}

export async function captureRunContext(input: {
  mode: RulesMode
  rulesDir: string
  projectId: string
  taskId?: string
  requestId?: string
  baseCommit?: string | null
  inputTreeHash?: string | null
  metadata?: SelectionMetadata
  stages: { stage: string; role: string }[]
  previous?: RunContext
  sourceRunId?: string
  memoryMode?: MemoryMode
  projectRepoRoot?: string
  memoryFs?: MemoryFs
  memorySourceCommit?: string
  memoryStackVersions?: Record<string, string>
}): Promise<RunContext> {
  const context: RunContext = {
    schemaVersion: input.mode === "on" ? 2 : 1,
    verification: "unverified",
    delivery: "selected",
    mode: input.mode,
    projectId: input.projectId,
    ...(input.taskId ? { taskId: input.taskId } : {}),
    ...(input.requestId ? { requestId: input.requestId } : {}),
    baseCommit: input.baseCommit ?? null,
    inputTreeHash: input.inputTreeHash ?? null,
    metadata: structuredClone(input.metadata ?? {}),
    stages: {}, ruleManifest: [],
    permissionSnapshot: {
      allowedFiles: [...(input.metadata?.allowedFiles ?? [])],
      enforcementMode: "prompt-only",
      reason: "Context selection does not grant permissions or enforce host filesystem/network access",
    },
    selectionDiagnostics: [],
    contextEstimate: { estimated: true, estimateMethod: "chars_div_4_ceil", rulesTokens: 0 },
  }
  if (input.mode === "off") {
    if (input.sourceRunId) context.delta = { sourceRunId: input.sourceRunId, added: [], removed: (input.previous?.ruleManifest ?? []).map((r) => r.id).sort(), changed: [] }
  } else {
    try {
      context.catalogue = await loadRuleIndex(input.rulesDir)
      context.indexDigest = context.catalogue.indexDigest
      const projectRule = input.metadata?.projectKey
        ? await readRuleFileSafe(input.rulesDir, `projects/${input.metadata.projectKey}.md`, { optional: true }) : null
      context.projectRule = projectRule ? { text: projectRule.text } : null
      for (const { stage, role } of input.stages) {
        const selection = selectRules({ index: context.catalogue, ...context.metadata, stage, role, projectRuleText: context.projectRule?.text ?? null })
        if (!selection.ok) throw new Error(selection.blockedReason)
        context.stages[stage] = selection
        context.resolverVersion = selection.resolverVersion
      }
      context.ruleManifest = uniqueRules(Object.values(context.stages).flatMap((s) => s.selected))
      context.contextEstimate.rulesTokens = Math.max(0, ...Object.values(context.stages).map((s) => s.budget.usedTokens))
      context.verification = input.mode === "on" ? "hash-verified" : "unverified"
    } catch (error) {
      if (input.mode === "on") throw error
      context.selectionDiagnostics.push(`shadow: ${error instanceof Error ? error.message : String(error)}`)
    }
    if (input.previous || input.sourceRunId) {
      const fingerprint = (rule: SelectedRule) => JSON.stringify([rule.version, rule.sha256, rule.source])
      const old = new Map((input.previous?.ruleManifest ?? []).map((r) => [r.id, fingerprint(r)]))
      const current = new Map(context.ruleManifest.map((r) => [r.id, fingerprint(r)]))
      context.delta = {
        ...(input.sourceRunId ? { sourceRunId: input.sourceRunId } : {}),
        added: [...current.keys()].filter((id) => !old.has(id)).sort(),
        removed: [...old.keys()].filter((id) => !current.has(id)).sort(),
        changed: [...current.keys()].filter((id) => old.has(id) && old.get(id) !== current.get(id)).sort(),
      }
    }
  }
  if ((input.memoryMode ?? "off") === "on" && input.projectRepoRoot) {
    const frozen = await freezeMemorySnapshot({
      project: { id: input.projectId, repoRoot: input.projectRepoRoot },
      sourceCommit: input.baseCommit ?? input.memorySourceCommit ?? "HEAD",
      query: {
        taskId: input.taskId ?? input.requestId ?? "plan",
        stage: input.stages[0]?.stage ?? "implementation",
        tags: input.metadata?.tags ?? [],
        allowedFiles: input.metadata?.allowedFiles ?? [],
        stackVersions: input.memoryStackVersions ?? {},
      },
      fs: input.memoryFs ?? nodeMemoryFs,
    })
    context.memoryMode = "on"
    context.memoryManifest = frozen.manifest
    context.memoryDigest = frozen.digest
    context.memoryPromptBlock = frozen.promptBlock
    if (input.previous?.memoryManifest || input.sourceRunId) {
      context.memoryDelta = {
        ...(input.sourceRunId ? { sourceRunId: input.sourceRunId } : {}),
        ...memoryDelta(input.previous?.memoryManifest, frozen.manifest),
      }
    }
  }
  return context
}

function uniqueRules(rules: SelectedRule[]) {
  return [...new Map(rules.map((r) => [r.id, r])).values()]
}

/** Re-evaluate applicability against the frozen bytes, adding only; never change grants/scope. */
export function selectStageContext(context: RunContext, stage: string, role: string, changedFiles: string[] = []): RuleSelectionResult {
  const original = context.stages[stage]
  if (!context.catalogue || !original || original.role !== role) throw new Error(`No frozen rules for ${stage}/${role}`)
  for (const entry of context.catalogue.entries) {
    if (entry.text !== undefined && sha256Lf(entry.text) !== entry.sha256) throw new Error(`Frozen rule hash mismatch: ${entry.id}`)
  }
  for (const rule of original.selected) {
    if (sha256Lf(rule.text) !== rule.sha256) throw new Error(`Frozen rule hash mismatch: ${rule.id}`)
  }
  if (!changedFiles.length) return original
  const additional = selectRules({ index: context.catalogue, ...context.metadata, stage, role, changedFiles, projectRuleText: context.projectRule?.text ?? null })
  if (!additional.ok) throw new Error(additional.blockedReason)
  const selected = uniqueRules([...original.selected, ...additional.selected])
  const usedTokens = selected.reduce((sum, rule) => sum + estimateRuleTokens(rule.text), 0)
  if (usedTokens > original.budget.limitTokens) throw new Error("Additional applicable rules exceed frozen rules budget; split task")
  return {
    ...additional, selected,
    policyDigest: sha256Lf(JSON.stringify(selected.map(({ id, sha256 }) => ({ id, sha256 })))),
    budget: { ...additional.budget, usedTokens, requiredTokens: selected.filter((r) => r.required).reduce((n, r) => n + r.estimatedTokens, 0), optionalTokens: selected.filter((r) => !r.required).reduce((n, r) => n + r.estimatedTokens, 0) },
    snapshotText: selected.map((r) => `## [${r.id}] (${r.source})\n\n${r.text}`).join("\n\n---\n\n"),
  }
}

/** Copy all resources beside SKILL.md, preserving relative links. Reject links and raced hash changes. */
export async function copySkillResources(skill: ResolvedSkill, destination: string): Promise<string> {
  const skillFile = path.resolve(skill.path)
  const source = path.dirname(skillFile)
  const copy = async (from: string, to: string): Promise<void> => {
    const stat = await fsp.lstat(from)
    if (stat.isSymbolicLink()) throw new Error(`Skill resource symlink is not allowed: ${skill.id}`)
    if (stat.isDirectory()) {
      await fsp.mkdir(to, { recursive: true })
      for (const name of (await fsp.readdir(from)).sort()) await copy(path.join(from, name), path.join(to, name))
    } else if (stat.isFile()) {
      const bytes = await fsp.readFile(from)
      if (from === skillFile && sha256Lf(bytes.toString("utf8")) !== skill.sha256) throw new Error(`Skill hash mismatch: ${skill.id}`)
      await fsp.writeFile(to, bytes)
    } else throw new Error(`Unsupported skill resource: ${skill.id}`)
  }
  await copy(source, destination)
  return path.join(destination, path.basename(skill.path))
}
