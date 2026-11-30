import { redactSecrets } from "./adapters/claude"
import type { MemoryManifest, MemoryStatus } from "./project-memory-contract"

/**
 * Read models for task detail. Everything here is bounded and redacted: rule and memory
 * text, raw candidates and prompt blocks never leave this module. Legacy data that lacks
 * the new fields is reported as unknown/unverified instead of being backfilled as passed.
 */
export const RUN_CONTEXT_VIEW_LIMITS = {
  rules: 100,
  memory: 100,
  files: 200,
  diagnostics: 50,
  stages: 30,
  artifacts: 200,
  receipts: 100,
  catalogue: 500,
  string: 500,
  depth: 8,
  array: 100,
} as const

const L = RUN_CONTEXT_VIEW_LIMITS

/** Keys that carry rule/memory bodies, prompt blocks or raw memory candidates. */
const TEXT_KEYS = new Set([
  "text", "snapshotText", "memoryPromptBlock", "promptBlock", "content", "body",
  "rawCandidate", "candidate", "candidates", "raw", "rawText",
])

type Json = Record<string, unknown>
const isObj = (v: unknown): v is Json => v !== null && typeof v === "object" && !Array.isArray(v)
const clip = (v: unknown, max: number = L.string): string => redactSecrets(String(v ?? "")).slice(0, max)
const str = (v: unknown): string | undefined => (typeof v === "string" ? clip(v) : undefined)
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined)
const ver = (v: unknown): number | string => (typeof v === "number" ? v : clip(v, 64))
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** Recursively drop text-like keys; cap depth, array length and string length; cycle safe. */
export function stripNestedText(value: unknown, seen: WeakSet<object> = new WeakSet(), depth = 0): unknown {
  if (typeof value === "string") return clip(value)
  if (value === null || typeof value !== "object") return value
  if (seen.has(value) || depth >= L.depth) return undefined
  seen.add(value)
  if (Array.isArray(value)) return value.slice(0, L.array).map((item) => stripNestedText(item, seen, depth + 1))
  const out: Json = {}
  for (const [key, val] of Object.entries(value)) {
    if (TEXT_KEYS.has(key)) continue
    const next = stripNestedText(val, seen, depth + 1)
    if (next !== undefined) out[key] = next
  }
  return out
}

export interface RuleViewEntry {
  id: string
  version: number | string
  sha256: string
  source: string
  layer?: string
  required?: boolean
  selectionReason: string
  estimatedTokens?: number
}

export interface MemoryViewEntry {
  id: string
  version: number | string
  sha256: string
  status: string
  selectionReason: string
}

export interface RunContextView {
  legacy: boolean
  verification: "hash-verified" | "unverified" | "unknown/unverified"
  /** selected = chosen by the resolver; provided = confirmed inlined into a stage (see rules manifest). */
  delivery: "selected" | "provided" | "unknown"
  schemaVersion: number | null
  mode: string | null
  projectId?: string
  taskId?: string
  requestId?: string
  baseCommit: string | null
  inputTreeHash: string | null
  resolverVersion?: string
  indexDigest?: string
  rules: { selected: RuleViewEntry[]; total: number; truncated: boolean; stages: Record<string, { status?: string; policyDigest?: string; selectedCount: number }>; delta?: { added: string[]; removed: string[]; changed: string[] } }
  memory: null | { mode: string | null; projectId?: string; sourceCommit?: string; indexDigest?: string; digest?: string; entries: MemoryViewEntry[]; total: number; truncated: boolean; delta?: { added: string[]; removed: string[]; changed: string[] } }
  permission: { allowedFiles: string[]; totalFiles: number; enforcementMode: string; reason: string }
  contextEstimate: { estimated: true; rulesTokens: number } | null
  diagnostics: string[]
}

function idList(v: unknown): string[] {
  return list(v).slice(0, L.array).map((x) => clip(x, 200))
}

function deltaView(v: unknown) {
  if (!isObj(v)) return undefined
  return { added: idList(v.added), removed: idList(v.removed), changed: idList(v.changed) }
}

function ruleEntry(raw: unknown): RuleViewEntry | null {
  if (!isObj(raw) || typeof raw.id !== "string") return null
  return {
    id: clip(raw.id, 200),
    version: ver(raw.version),
    sha256: clip(raw.sha256, 64),
    source: clip(raw.source, 300),
    ...(typeof raw.layer === "string" ? { layer: clip(raw.layer, 32) } : {}),
    ...(typeof raw.required === "boolean" ? { required: raw.required } : {}),
    selectionReason: clip(raw.selectionReason),
    ...(num(raw.estimatedTokens) !== undefined ? { estimatedTokens: num(raw.estimatedTokens) } : {}),
  }
}

const LEGACY_VIEW: RunContextView = {
  legacy: true,
  verification: "unknown/unverified",
  delivery: "unknown",
  schemaVersion: null,
  mode: null,
  baseCommit: null,
  inputTreeHash: null,
  rules: { selected: [], total: 0, truncated: false, stages: {} },
  memory: null,
  permission: { allowedFiles: [], totalFiles: 0, enforcementMode: "unknown", reason: "legacy run: no frozen context" },
  contextEstimate: null,
  diagnostics: [],
}

/** Bounded DTO of a frozen RunContext. Accepts unknown so legacy/malformed JSON degrades safely. */
export function buildRunContextView(context: unknown): RunContextView {
  if (!isObj(context) || !("mode" in context || "ruleManifest" in context || "schemaVersion" in context)) {
    return structuredClone(LEGACY_VIEW)
  }
  const manifest = list(context.ruleManifest).map(ruleEntry).filter((r): r is RuleViewEntry => r !== null)
  const stages: RunContextView["rules"]["stages"] = {}
  if (isObj(context.stages)) {
    for (const [name, raw] of Object.entries(context.stages).slice(0, L.stages)) {
      if (!isObj(raw)) continue
      stages[clip(name, 64)] = {
        ...(str(raw.status) ? { status: str(raw.status) } : {}),
        ...(str(raw.policyDigest) ? { policyDigest: str(raw.policyDigest) } : {}),
        selectedCount: list(raw.selected).length,
      }
    }
  }
  const verification = context.verification === "hash-verified" ? "hash-verified" : "unverified"
  const perm = isObj(context.permissionSnapshot) ? context.permissionSnapshot : {}
  const allowed = list(perm.allowedFiles).filter((f): f is string => typeof f === "string")

  let memory: RunContextView["memory"] = null
  if (isObj(context.memoryManifest)) {
    const entries: MemoryViewEntry[] = list(context.memoryManifest.entries)
      .filter((e): e is Json => isObj(e) && typeof e.id === "string")
      .map((e) => ({ id: clip(e.id, 200), version: ver(e.version), sha256: clip(e.sha256, 64), status: clip(e.status, 32), selectionReason: clip(e.selectionReason) }))
    memory = {
      mode: str(context.memoryMode) ?? null,
      ...(str(context.memoryManifest.projectId) ? { projectId: str(context.memoryManifest.projectId) } : {}),
      ...(str(context.memoryManifest.sourceCommit) ? { sourceCommit: str(context.memoryManifest.sourceCommit) } : {}),
      ...(str(context.memoryManifest.indexDigest) ? { indexDigest: str(context.memoryManifest.indexDigest) } : {}),
      ...(str(context.memoryDigest) ? { digest: str(context.memoryDigest) } : {}),
      entries: entries.slice(0, L.memory),
      total: entries.length,
      truncated: entries.length > L.memory,
      ...(deltaView(context.memoryDelta) ? { delta: deltaView(context.memoryDelta) } : {}),
    }
  }
  const estimate = isObj(context.contextEstimate) ? num(context.contextEstimate.rulesTokens) : undefined

  return {
    legacy: false,
    verification,
    delivery: context.delivery === "provided" ? "provided" : "selected",
    schemaVersion: num(context.schemaVersion) ?? null,
    mode: str(context.mode) ?? null,
    ...(str(context.projectId) ? { projectId: str(context.projectId) } : {}),
    ...(str(context.taskId) ? { taskId: str(context.taskId) } : {}),
    ...(str(context.requestId) ? { requestId: str(context.requestId) } : {}),
    baseCommit: str(context.baseCommit) ?? null,
    inputTreeHash: str(context.inputTreeHash) ?? null,
    ...(str(context.resolverVersion) ? { resolverVersion: str(context.resolverVersion) } : {}),
    ...(str(context.indexDigest) ? { indexDigest: str(context.indexDigest) } : {}),
    rules: {
      selected: manifest.slice(0, L.rules),
      total: manifest.length,
      truncated: manifest.length > L.rules,
      stages,
      ...(deltaView(context.delta) ? { delta: deltaView(context.delta) } : {}),
    },
    memory,
    permission: {
      allowedFiles: allowed.slice(0, L.files).map((f) => clip(f, 300)),
      totalFiles: allowed.length,
      enforcementMode: str(perm.enforcementMode) ?? "unknown",
      reason: clip(perm.reason),
    },
    contextEstimate: estimate === undefined ? null : { estimated: true, rulesTokens: estimate },
    diagnostics: list(context.selectionDiagnostics).slice(0, L.diagnostics).map((d) => clip(d)),
  }
}

export interface PermissionStageView {
  role?: string
  requested: string[]
  effective: string[]
  capabilities: Record<string, { requested: boolean; effective: boolean; enforcementMode: string; reason: string }>
  grantRefs: string[]
  policyDigest?: string
  expiresAt: string | null
}

export interface PermissionView {
  verification: "platform-actions" | "legacy-unverified"
  stages: Record<string, PermissionStageView>
}

/** Grants and enforcementMode per stage; actor ids and action digests are not exposed. */
export function buildPermissionView(snapshots: unknown, verification: unknown): PermissionView {
  if (!isObj(snapshots)) return { verification: "legacy-unverified", stages: {} }
  const stages: Record<string, PermissionStageView> = {}
  for (const [stage, raw] of Object.entries(snapshots).slice(0, L.stages)) {
    if (!isObj(raw)) continue
    const capabilities: PermissionStageView["capabilities"] = {}
    if (isObj(raw.capabilities)) {
      for (const [cap, dec] of Object.entries(raw.capabilities).slice(0, 30)) {
        if (!isObj(dec)) continue
        capabilities[clip(cap, 32)] = {
          requested: dec.requested === true,
          effective: dec.effective === true,
          enforcementMode: clip(dec.enforcementMode, 32),
          reason: clip(dec.reason),
        }
      }
    }
    stages[clip(stage, 64)] = {
      ...(isObj(raw.identity) && str(raw.identity.role) ? { role: str(raw.identity.role) } : {}),
      requested: idList(raw.requested),
      effective: idList(raw.effective),
      capabilities,
      grantRefs: idList(raw.grantRefs),
      ...(str(raw.policyDigest) ? { policyDigest: str(raw.policyDigest) } : {}),
      expiresAt: str(raw.expiresAt) ?? null,
    }
  }
  return { verification: verification === "platform-actions" ? "platform-actions" : "legacy-unverified", stages }
}

export interface ReceiptSummary {
  status: "passed" | "failed" | "incomplete" | "unknown/unverified"
  counts: { passed: number; failed: number; skipped: number; blocked: number }
  receipts: { checkId: string; script: string; status: string; exitCode: number | null; timedOut: boolean; required: boolean; evidenceHash: string; durationMs: number | null }[]
}

/** skipped and blocked are never counted as passed; command output is not included. */
export function summarizeReceipts(receipts: unknown): ReceiptSummary {
  const counts = { passed: 0, failed: 0, skipped: 0, blocked: 0 }
  const rows: ReceiptSummary["receipts"] = []
  for (const raw of list(receipts)) {
    if (!isObj(raw)) continue
    const status = typeof raw.status === "string" && Object.hasOwn(counts, raw.status) ? (raw.status as keyof typeof counts) : "failed"
    counts[status] += 1
    if (rows.length < L.receipts) {
      rows.push({
        checkId: clip(raw.checkId, 200), script: clip(raw.script, 200), status,
        exitCode: num(raw.exitCode) ?? null, timedOut: raw.timedOut === true, required: raw.required !== false,
        evidenceHash: clip(raw.evidenceHash, 64), durationMs: num(raw.durationMs) ?? null,
      })
    }
  }
  const total = counts.passed + counts.failed + counts.skipped + counts.blocked
  const status: ReceiptSummary["status"] = total === 0 ? "unknown/unverified"
    : counts.failed > 0 ? "failed"
    : counts.skipped + counts.blocked > 0 ? "incomplete"
    : "passed"
  return { status, counts, receipts: rows }
}

export interface OutcomeEvent { id?: unknown; type: string; payload: unknown; createdAt?: unknown }
export interface OutcomeRelease { id: string; state: string; target?: string; sha?: string; createdAt?: unknown }

export interface OutcomeView {
  /** Orchestration state; COMPLETED does not imply verified, integrated or deployed. */
  taskState: string
  implementation: { status: "completed" | "in-progress" | "not-completed" }
  verification: { status: ReceiptSummary["status"]; counts?: ReceiptSummary["counts"] }
  integration: { status: "integrated" | "failed" | "pushed" | "unknown/unverified"; reason?: string; branch?: string; sha?: string }
  deployment: { status: "none" | "deploying" | "deployed" | "failed" | "rolled-back" | "pending-approval" | "unknown"; releaseId?: string; target?: string; reason?: string }
}

const INTEGRATION_EVENTS = new Set(["task.integrated", "task.integration_failed", "task.pushed"])
const DEPLOY_EVENTS = new Set(["task.deployed", "task.deployment_failed"])
const eventOrder = (e: OutcomeEvent): number => {
  const id = typeof e.id === "bigint" ? Number(e.id) : typeof e.id === "number" ? e.id : Number(e.id)
  if (Number.isFinite(id)) return id
  const t = e.createdAt instanceof Date ? e.createdAt.getTime() : Date.parse(String(e.createdAt ?? ""))
  return Number.isFinite(t) ? t : 0
}

const RELEASE_STATUS: Record<string, OutcomeView["deployment"]["status"]> = {
  DRAFT: "pending-approval", WAITING_DEPLOY_APPROVAL: "pending-approval", DEPLOYING: "deploying",
  DEPLOYED: "deployed", FAILED: "failed", ROLLING_BACK: "deploying", ROLLED_BACK: "rolled-back",
}

/** Independent code / verification / integration / deployment outcomes. Never alters TaskState. */
export function buildOutcomeView(input: { taskState: string; events: OutcomeEvent[]; releases: OutcomeRelease[]; receipts?: ReceiptSummary }): OutcomeView {
  const state = input.taskState
  const implementation: OutcomeView["implementation"] = {
    status: state === "COMPLETED" ? "completed" : ["FAILED", "CANCELLED", "BLOCKED", "DRAFT", "PLANNED"].includes(state) ? "not-completed" : "in-progress",
  }
  const receipts = input.receipts ?? summarizeReceipts(undefined)
  const verification: OutcomeView["verification"] = { status: receipts.status, ...(receipts.status === "unknown/unverified" ? {} : { counts: receipts.counts }) }

  const sorted = [...input.events].sort((a, b) => eventOrder(a) - eventOrder(b))
  let integration: OutcomeView["integration"] = { status: "unknown/unverified" }
  for (const e of sorted.filter((x) => INTEGRATION_EVENTS.has(x.type))) {
    const p = isObj(e.payload) ? e.payload : {}
    const base = { ...(str(p.branch) ? { branch: str(p.branch) } : {}), ...(str(p.sha) ? { sha: str(p.sha) } : {}) }
    if (e.type === "task.integration_failed") integration = { status: "failed", reason: clip(p.reason, 300), ...base }
    else if (e.type === "task.integrated") {
      integration = p.pushed !== true
        ? { status: "failed", reason: clip(p.pushError ?? "merged but push failed", 300), ...base }
        : { status: "integrated", ...base }
    } else integration = { status: "pushed", ...base }
  }

  let deployment: OutcomeView["deployment"] = { status: "none" }
  const time = (r: OutcomeRelease) => (r.createdAt instanceof Date ? r.createdAt.getTime() : Date.parse(String(r.createdAt ?? "")) || 0)
  const release = [...input.releases].sort((a, b) => time(b) - time(a))[0]
  if (release) {
    deployment = {
      status: RELEASE_STATUS[release.state] ?? "unknown", releaseId: clip(release.id, 100),
      ...(release.target ? { target: clip(release.target, 100) } : {}),
    }
  } else {
    const last = sorted.filter((x) => DEPLOY_EVENTS.has(x.type)).pop()
    if (last) {
      const p = isObj(last.payload) ? last.payload : {}
      deployment = last.type === "task.deployed" ? { status: "deployed" } : { status: "failed", reason: clip(p.reason ?? p.error, 300) }
    }
  }
  return { taskState: state, implementation, verification, integration, deployment }
}

export interface ArtifactRow { id: string; path: string; type: string; sha256: string; producedByRunId?: string | null }
export interface ArtifactLink {
  id: string
  name: string
  type: string
  sha256: string
  kind: "receipts" | "receipt" | "handoff" | "rules-manifest" | "other"
  taskRunId: string
  agentRunId: string
}

function artifactKind(name: string): ArtifactLink["kind"] {
  if (name === "verification-receipts.json") return "receipts"
  if (/^check-\d+\.json$/.test(name)) return "receipt"
  if (name === "rules-manifest.json") return "rules-manifest"
  if (/handoff/i.test(name)) return "handoff"
  return "other"
}

/** Only artifacts produced by an agent run of this task are linked; paths are reduced to a file name. */
export function buildArtifactLinks(artifacts: ArtifactRow[], runs: { id: string; agentRuns?: { id: string }[] }[]): ArtifactLink[] {
  const owner = new Map<string, string>()
  for (const run of runs) for (const ar of run.agentRuns ?? []) owner.set(ar.id, run.id)
  const out: ArtifactLink[] = []
  for (const a of artifacts) {
    const taskRunId = a.producedByRunId ? owner.get(a.producedByRunId) : undefined
    if (!taskRunId || !a.producedByRunId) continue
    const name = a.path.split(/[\\/]/).pop() ?? ""
    out.push({ id: a.id, name: clip(name, 200), type: clip(a.type, 100), sha256: clip(a.sha256, 64), kind: artifactKind(name), taskRunId, agentRunId: a.producedByRunId })
    if (out.length >= L.artifacts) break
  }
  return out
}

export interface CatalogueInput {
  file: string; sha256: string; roles: string[]; id?: string; version?: number | string
  layer?: string; summary?: string; required?: boolean; stages?: string[]; content?: string
}
export interface CatalogueEntryView {
  file: string; sha256: string; roles: string[]; id?: string; version?: number | string
  layer?: string; summary?: string; required?: boolean; stages?: string[]
}

/** Rules catalogue for the UI: metadata only, no rule bodies, bounded. */
export function buildRulesCatalogueView(listed: CatalogueInput[]): { entries: CatalogueEntryView[]; total: number; truncated: boolean } {
  const entries = listed.slice(0, L.catalogue).map((r): CatalogueEntryView => ({
    file: clip(r.file, 300), sha256: clip(r.sha256, 64), roles: idList(r.roles),
    ...(r.id !== undefined ? { id: clip(r.id, 200) } : {}),
    ...(r.version !== undefined ? { version: ver(r.version) } : {}),
    ...(r.layer !== undefined ? { layer: clip(r.layer, 32) } : {}),
    ...(r.summary !== undefined ? { summary: clip(r.summary) } : {}),
    ...(r.required !== undefined ? { required: r.required } : {}),
    ...(r.stages ? { stages: idList(r.stages) } : {}),
  }))
  return { entries, total: listed.length, truncated: listed.length > L.catalogue }
}

export const MEMORY_VIEW_MAX_ENTRIES = 50

export interface MemoryView {
  projectId: string
  digest: string
  entries: Array<{ id: string; version: number; status: MemoryStatus; selectionReason: string; state: "selected" | "provided" | "unverified" }>
  truncated: boolean
}

const MEMORY_STATUSES: readonly MemoryStatus[] = ["accepted", "stale", "superseded", "legacy-unverified"]

/**
 * Memory DTO for task detail: ids, versions, status and reasons only, never entry text.
 * Returns undefined when the run has no memory data or it belongs to another project.
 * Only a hash-verified run that delivered its context is "provided"; legacy/unverified runs are "unverified".
 */
export function buildMemoryView(runContext: unknown, taskProjectId: string): MemoryView | undefined {
  if (!isObj(runContext) || !isObj(runContext.memoryManifest)) return undefined
  const manifest = runContext.memoryManifest as Partial<MemoryManifest> & Json
  if (manifest.projectId !== taskProjectId) return undefined
  if (typeof runContext.projectId === "string" && runContext.projectId !== taskProjectId) return undefined
  const state: MemoryView["entries"][number]["state"] =
    runContext.verification !== "hash-verified" ? "unverified" : runContext.delivery === "provided" ? "provided" : "selected"
  const all = list(manifest.entries).filter((e): e is Json => isObj(e) && typeof e.id === "string")
  return {
    projectId: clip(manifest.projectId, 200),
    digest: clip(str(runContext.memoryDigest) ?? "", 64),
    entries: all.slice(0, MEMORY_VIEW_MAX_ENTRIES).map((e) => ({
      id: clip(e.id, 200),
      version: num(e.version) ?? 0,
      status: MEMORY_STATUSES.includes(e.status as MemoryStatus) ? (e.status as MemoryStatus) : "legacy-unverified",
      selectionReason: clip(e.selectionReason),
      state,
    })),
    truncated: all.length > MEMORY_VIEW_MAX_ENTRIES,
  }
}
