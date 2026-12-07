import { createHash } from "node:crypto"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import { redactSecrets } from "./adapters/claude"
import {
  assertSafeArtifactPath,
  readArtifact,
  writeArtifactAtomic,
} from "./artifacts"
import { recordEvent, type PrismaTransactionClient } from "./events"
import {
  assertPlatformAction,
  PermissionDeniedError,
  type PermissionGuard,
  type PermissionSnapshot,
  type PlatformAction,
} from "./execution-permissions"
import { normalizeScopePath } from "./file-scope"
import { killOwnedProcessTree } from "./process"
import { VERIFICATION_SCRIPT_TIMEOUT_MS } from "./verification-output"
import {
  verifyRegisteredReceipts,
  type ReceiptBinding,
  type VerificationReceipt,
} from "./verification-receipts"

export const LIFECYCLE_HOOK_IDS = [
  "beforeTask",
  "beforeStage",
  "beforeRiskyAction",
  "beforeVerification",
  "beforeHandoff",
  "afterTask",
  "onError",
] as const

export type LifecycleHookId = (typeof LIFECYCLE_HOOK_IDS)[number]

export const LIFECYCLE_HOOK_VERSION = 1 as const

export type HookStatus = "pass" | "block" | "fail"

export type HookRecoveryDecision =
  | "reconcile"
  | "cleanup_only"
  | "defer_to_reaper"
  | "preserve_control"
  | "retry_safe"
  | "abort"

export interface HookPolicy {
  hookId: LifecycleHookId
  version: number
  timeoutMs: number
  maxRetries: number
  required: boolean
  retryDelayMs: number
}

export const DEFAULT_HOOK_POLICIES: Record<LifecycleHookId, HookPolicy> = {
  beforeTask: {
    hookId: "beforeTask",
    version: LIFECYCLE_HOOK_VERSION,
    timeoutMs: 30_000,
    maxRetries: 2,
    required: true,
    retryDelayMs: 0,
  },
  beforeStage: {
    hookId: "beforeStage",
    version: LIFECYCLE_HOOK_VERSION,
    timeoutMs: 10_000,
    maxRetries: 2,
    required: true,
    retryDelayMs: 0,
  },
  beforeRiskyAction: {
    hookId: "beforeRiskyAction",
    version: LIFECYCLE_HOOK_VERSION,
    timeoutMs: 5_000,
    maxRetries: 0,
    required: true,
    retryDelayMs: 0,
  },
  beforeVerification: {
    hookId: "beforeVerification",
    version: LIFECYCLE_HOOK_VERSION,
    timeoutMs: 10_000,
    maxRetries: 1,
    required: true,
    retryDelayMs: 0,
  },
  beforeHandoff: {
    hookId: "beforeHandoff",
    version: LIFECYCLE_HOOK_VERSION,
    timeoutMs: 10_000,
    maxRetries: 0,
    required: true,
    retryDelayMs: 0,
  },
  afterTask: {
    hookId: "afterTask",
    version: LIFECYCLE_HOOK_VERSION,
    timeoutMs: 15_000,
    maxRetries: 3,
    required: false,
    retryDelayMs: 0,
  },
  onError: {
    hookId: "onError",
    version: LIFECYCLE_HOOK_VERSION,
    timeoutMs: 15_000,
    maxRetries: 0,
    required: false,
    retryDelayMs: 0,
  },
}

export class HookTransientError extends Error {
  readonly transient = true
  constructor(
    message: string,
    public readonly reasonCode = "transient_io_error"
  ) {
    super(message)
    this.name = "HookTransientError"
  }
}

export class HookBlockError extends Error {
  constructor(
    message: string,
    public readonly reasonCode = "hook_blocked",
    public readonly evidence: Record<string, unknown> = {}
  ) {
    super(message)
    this.name = "HookBlockError"
  }
}

export class UnknownSideEffectError extends Error {
  readonly unknownSideEffect = true
  constructor(
    message: string,
    public readonly reasonCode = "reconcile_required",
    public readonly evidence: Record<string, unknown> = {}
  ) {
    super(message)
    this.name = "UnknownSideEffectError"
  }
}

const TRANSIENT_ERRNO_CODES = new Set([
  "EAGAIN",
  "EBUSY",
  "ECONNRESET",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
  "EAI_AGAIN",
])

export function isUnknownSideEffectError(error: unknown): boolean {
  if (error instanceof UnknownSideEffectError) return true
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { unknownSideEffect?: unknown }).unknownSideEffect === true
  )
}

export function isTransientHookError(error: unknown): boolean {
  if (!error || isUnknownSideEffectError(error)) return false
  if (error instanceof HookBlockError || error instanceof PermissionDeniedError) return false
  if (error instanceof HookTransientError) return true
  if (typeof error === "object" && error !== null) {
    const obj = error as { transient?: unknown; code?: unknown; name?: unknown }
    if (obj.name === "AbortError") return false
    if (obj.transient === true) return true
    if (typeof obj.code === "string" && TRANSIENT_ERRNO_CODES.has(obj.code)) return true
  }
  return false
}

export interface HookIdentity {
  projectId: string
  taskId?: string | null
  requestId?: string | null
  taskRunId?: string | null
  agentRunId?: string | null
  stage?: string | null
  actionId?: string | null
}

export interface HookArtifactRef {
  path: string
  sha256: string
  type?: string
}

export interface HookCallbackResult {
  status: HookStatus
  reasonCode: string
  reason?: string
  evidence?: Record<string, unknown>
  artifactRefs?: HookArtifactRef[]
  requiresReconcile?: boolean
  recoveryDecision?: HookRecoveryDecision
}

export interface HookResult extends HookCallbackResult {
  hookId: LifecycleHookId
  hookVersion: number
  identity: HookIdentity
  inputDigest: string
  idempotencyKey: string
  attempts: number
  durationMs: number
  timedOut: boolean
  required: boolean
  deduplicated: boolean
  executedAt: string
}

export interface HookCallbackContext {
  hookId: LifecycleHookId
  hookVersion: number
  identity: HookIdentity
  inputDigest: string
  input: Record<string, unknown>
  attempt: number
  signal: AbortSignal
}

export type HookOverrideCallback = (
  ctx: HookCallbackContext
) => Promise<HookCallbackResult | void>

export type PipelineHookOverrides = Partial<
  Record<LifecycleHookId, HookOverrideCallback>
>

export type HookPolicyOverrides = Partial<
  Record<
    LifecycleHookId,
    Partial<Pick<HookPolicy, "timeoutMs" | "maxRetries" | "retryDelayMs">>
  >
>

export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return "null"
  if (typeof value === "boolean" || typeof value === "number") {
    return Number.isFinite(value) || typeof value === "boolean"
      ? JSON.stringify(value)
      : "null"
  }
  if (typeof value === "string") return JSON.stringify(value)
  if (value instanceof Date) return JSON.stringify(value.toISOString())
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`)
      .join(",")}}`
  }
  return JSON.stringify(String(value))
}

export function computeHookDigest(input: unknown): string {
  return createHash("sha256").update(canonicalJson(input)).digest("hex")
}

export function normalizeHookIdentity(identity: HookIdentity): HookIdentity {
  return {
    projectId: identity.projectId,
    taskId: identity.taskId ?? null,
    requestId: identity.requestId ?? null,
    taskRunId: identity.taskRunId ?? null,
    agentRunId: identity.agentRunId ?? null,
    stage: identity.stage ?? null,
    actionId: identity.actionId ?? null,
  }
}

export function computeHookIdempotencyKey(input: {
  hookId: LifecycleHookId
  hookVersion: number
  identity: HookIdentity
  inputDigest: string
}): string {
  const hash = computeHookDigest({
    hookId: input.hookId,
    hookVersion: input.hookVersion,
    identity: normalizeHookIdentity(input.identity),
    inputDigest: input.inputDigest,
  })
  return `${input.hookId}:v${input.hookVersion}:${hash}`
}

export interface HookExecutionStore {
  get(key: string): HookResult | undefined
  set(key: string, result: HookResult): void
  getInFlight(key: string): Promise<HookResult> | undefined
  setInFlight(key: string, promise: Promise<HookResult>): void
  deleteInFlight(key: string): void
}

export function createHookExecutionStore(): HookExecutionStore {
  const results = new Map<string, HookResult>()
  const inFlight = new Map<string, Promise<HookResult>>()
  return {
    get: (key) => results.get(key),
    set: (key, result) => {
      results.set(key, result)
    },
    getInFlight: (key) => inFlight.get(key),
    setInFlight: (key, promise) => {
      inFlight.set(key, promise)
    },
    deleteInFlight: (key) => {
      inFlight.delete(key)
    },
  }
}

function hookArtifactFilename(idempotencyKey: string): string {
  const hash = createHash("sha256").update(idempotencyKey).digest("hex").slice(0, 16)
  const hookPrefix = idempotencyKey.split(":")[0] || "hook"
  return `${hookPrefix}-${hash}.json`
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return
  if (signal?.aborted) throw new Error("Hook aborted")
  await new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(new Error("Hook aborted"))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    signal?.addEventListener("abort", onAbort, { once: true })
  })
}

export interface RunLifecycleHookOptions {
  hookId: LifecycleHookId
  identity: HookIdentity
  input: Record<string, unknown>
  inputDigest?: string
  callback: (ctx: HookCallbackContext) => Promise<HookCallbackResult | void>
  store?: HookExecutionStore
  policyOverride?: Partial<Pick<HookPolicy, "timeoutMs" | "maxRetries" | "retryDelayMs">>
  signal?: AbortSignal
  isRetryable?: (error: unknown) => boolean
  hooksDir?: string
  db?: PrismaClient
  recordHookEvent?: (payload: Record<string, unknown>) => Promise<void>
  recordArtifact?: (ref: HookArtifactRef) => Promise<void>
  /** When false, errors while persisting event/artifact do not reject; reflected in status when non-required. */
  bestEffortPersistence?: boolean
  /** Disable cache/in-flight deduplication so verification callbacks always run fresh. */
  bypassDedupe?: boolean
}

function safeErrorMessage(error: unknown): string {
  try {
    const raw =
      error instanceof Error
        ? error.message
        : String(error ?? "unknown error")
    return redactSecrets(raw).slice(0, 500)
  } catch {
    return "unserializable error"
  }
}

function redactHookValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof value === "string") return redactSecrets(value)
  if (value === null || typeof value !== "object" || value instanceof Date) {
    return value
  }
  if (seen.has(value)) return "[Circular]"
  seen.add(value)
  if (Array.isArray(value)) {
    return value.map((item) => redactHookValue(item, seen))
  }
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = redactHookValue(v, seen)
  }
  return out
}

function isCacheableHookResult(
  result: Pick<HookResult, "status" | "timedOut" | "reasonCode" | "requiresReconcile">,
  exhaustedTransient: boolean
): boolean {
  if (result.requiresReconcile) return true
  if (
    exhaustedTransient ||
    result.timedOut ||
    result.reasonCode === "hook_timeout" ||
    result.reasonCode === "hook_error" ||
    result.reasonCode === "aborted"
  ) {
    return false
  }
  return result.status === "pass" || result.status === "block"
}

function resolveHookPolicy(
  hookId: LifecycleHookId,
  override?: Partial<Pick<HookPolicy, "timeoutMs" | "maxRetries" | "retryDelayMs">>
): HookPolicy {
  const base = DEFAULT_HOOK_POLICIES[hookId]
  // Policy invariant: beforeRiskyAction and onError must never blind-retry.
  const maxRetries =
    hookId === "beforeRiskyAction" || hookId === "onError"
      ? 0
      : Math.max(0, override?.maxRetries ?? base.maxRetries)
  return {
    ...base,
    timeoutMs: Math.max(1, override?.timeoutMs ?? base.timeoutMs),
    maxRetries,
    retryDelayMs: Math.max(0, override?.retryDelayMs ?? base.retryDelayMs),
  }
}

/**
 * Executes one fixed TypeScript lifecycle hook with bounded timeout, bounded transient retry,
 * idempotent deduplication, and short post-I/O persistence (no DB tx held across hook I/O).
 */
export async function runLifecycleHook(
  options: RunLifecycleHookOptions
): Promise<HookResult> {
  const policy = resolveHookPolicy(options.hookId, options.policyOverride)
  const identity = normalizeHookIdentity(options.identity)
  const inputDigest = options.inputDigest ?? computeHookDigest(options.input)
  const idempotencyKey = computeHookIdempotencyKey({
    hookId: options.hookId,
    hookVersion: policy.version,
    identity,
    inputDigest,
  })

  const useCache = !options.bypassDedupe && options.hookId !== "beforeRiskyAction"
  const store = options.store
  if (useCache) {
    const cached = store?.get(idempotencyKey)
    if (cached) {
      return { ...cached, deduplicated: true }
    }

    const pending = store?.getInFlight(idempotencyKey)
    if (pending) {
      const settled = await pending
      return { ...settled, deduplicated: true }
    }
  }

  const execute = async (): Promise<HookResult> => {
    if (useCache && options.hooksDir) {
      try {
        const existing = await readArtifact(
          options.hooksDir,
          hookArtifactFilename(idempotencyKey)
        )
        const parsed = JSON.parse(existing.content) as HookResult
        if (
          parsed &&
          parsed.idempotencyKey === idempotencyKey &&
          isCacheableHookResult(parsed, false)
        ) {
          store?.set(idempotencyKey, parsed)
          return { ...parsed, deduplicated: true }
        }
      } catch {
        // No persisted record for this idempotency key yet.
      }
    }

    const startedAt = Date.now()
    const maxAttempts = 1 + policy.maxRetries
    const isRetryable = options.isRetryable ?? isTransientHookError
    let attempts = 0
    let finalOutcome: HookCallbackResult | null = null
    let timedOut = false
    let exhaustedTransient = false

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      attempts = attempt
      if (options.signal?.aborted) {
        finalOutcome = {
          status: policy.required ? "block" : "fail",
          reasonCode: "aborted",
          reason: `${options.hookId} aborted before attempt ${attempt}`,
        }
        break
      }

      const attemptAc = new AbortController()
      const onExternalAbort = () => attemptAc.abort()
      options.signal?.addEventListener("abort", onExternalAbort, { once: true })

      let timeoutHandle: ReturnType<typeof setTimeout> | undefined
      let attemptTimedOut = false

      const callbackPromise = Promise.resolve().then(() =>
        options.callback({
          hookId: options.hookId,
          hookVersion: policy.version,
          identity,
          inputDigest,
          input: options.input,
          attempt,
          signal: attemptAc.signal,
        })
      )
      // Prevent unhandled rejection if timeout settles before a late-failing callback.
      callbackPromise.catch(() => undefined)

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          attemptTimedOut = true
          attemptAc.abort()
          reject(new Error(`${options.hookId} timed out after ${policy.timeoutMs}ms`))
        }, policy.timeoutMs)
      })

      try {
        const raw = await Promise.race([callbackPromise, timeoutPromise])
        finalOutcome = raw ?? {
          status: "pass",
          reasonCode: "ok",
        }
        break
      } catch (err) {
        if (attemptTimedOut) {
          timedOut = true
          finalOutcome = {
            status: policy.required ? "block" : "fail",
            reasonCode: "hook_timeout",
            reason: `${options.hookId} timed out after ${policy.timeoutMs}ms`,
          }
          break
        }

        if (isUnknownSideEffectError(err)) {
          const extra = err as { reasonCode?: string; evidence?: Record<string, unknown> }
          finalOutcome = {
            status: policy.required ? "block" : "fail",
            reasonCode: extra.reasonCode ?? "reconcile_required",
            reason: safeErrorMessage(err),
            evidence: extra.evidence,
            requiresReconcile: true,
            recoveryDecision: "reconcile",
          }
          break
        }

        if (err instanceof HookBlockError || err instanceof PermissionDeniedError) {
          finalOutcome = {
            status: "block",
            reasonCode:
              err instanceof HookBlockError ? err.reasonCode : "permission_denied",
            reason: safeErrorMessage(err),
            evidence: err instanceof HookBlockError ? err.evidence : undefined,
          }
          break
        }

        const retryable = isRetryable(err)
        const canRetry =
          attempt < maxAttempts && !options.signal?.aborted && retryable
        if (canRetry) {
          try {
            await sleepWithAbort(policy.retryDelayMs, options.signal)
            continue
          } catch {
            finalOutcome = {
              status: policy.required ? "block" : "fail",
              reasonCode: "aborted",
              reason: `${options.hookId} aborted during retry backoff`,
            }
            break
          }
        }

        if (retryable) exhaustedTransient = true
        finalOutcome = {
          status: policy.required ? "block" : "fail",
          reasonCode:
            err instanceof HookTransientError ? err.reasonCode : "hook_error",
          reason: safeErrorMessage(err),
        }
        break
      } finally {
        if (timeoutHandle !== undefined) clearTimeout(timeoutHandle)
        options.signal?.removeEventListener("abort", onExternalAbort)
      }
    }

    const baseOutcome = finalOutcome ?? {
      status: policy.required ? ("block" as const) : ("fail" as const),
      reasonCode: "hook_error",
      reason: `${options.hookId} did not produce a result`,
    }

    const sanitizedOutcome: HookCallbackResult = {
      ...baseOutcome,
      ...(baseOutcome.reason !== undefined
        ? { reason: redactSecrets(baseOutcome.reason).slice(0, 500) }
        : {}),
      ...(baseOutcome.evidence !== undefined
        ? { evidence: redactHookValue(baseOutcome.evidence) as Record<string, unknown> }
        : {}),
    }

    let result: HookResult = {
      ...sanitizedOutcome,
      hookId: options.hookId,
      hookVersion: policy.version,
      identity,
      inputDigest,
      idempotencyKey,
      attempts,
      durationMs: Math.max(0, Date.now() - startedAt),
      timedOut,
      required: policy.required,
      deduplicated: false,
      executedAt: new Date().toISOString(),
    }

    // Persist hook artifact and event outside any long callback I/O.
    const shouldCache = useCache && isCacheableHookResult(result, exhaustedTransient)
    const persistErrors: string[] = []
    if (options.hooksDir && shouldCache) {
      try {
        const written = await writeArtifactAtomic(
          options.hooksDir,
          hookArtifactFilename(idempotencyKey),
          JSON.stringify(result, null, 2)
        )
        const ref: HookArtifactRef = {
          path: written.path,
          sha256: written.sha256,
          type: "application/json",
        }
        result = {
          ...result,
          artifactRefs: [...(result.artifactRefs ?? []), ref],
        }
        if (options.recordArtifact) {
          await options.recordArtifact(ref)
        }
      } catch (err) {
        persistErrors.push(redactSecrets(err instanceof Error ? err.message : String(err)))
      }
    }

    const eventPayload: Record<string, unknown> = {
      hookId: result.hookId,
      hookVersion: result.hookVersion,
      idempotencyKey: result.idempotencyKey,
      inputDigest: result.inputDigest,
      identity: result.identity,
      status: result.status,
      reasonCode: result.reasonCode,
      ...(result.reason ? { reason: result.reason } : {}),
      attempts: result.attempts,
      durationMs: result.durationMs,
      timedOut: result.timedOut,
      required: result.required,
      ...(result.requiresReconcile ? { requiresReconcile: true } : {}),
      ...(result.recoveryDecision ? { recoveryDecision: result.recoveryDecision } : {}),
    }

    if (options.recordHookEvent) {
      try {
        await options.recordHookEvent(eventPayload)
      } catch (err) {
        persistErrors.push(redactSecrets(err instanceof Error ? err.message : String(err)))
      }
    } else if (options.db) {
      try {
        await options.db.$transaction((tx) =>
          recordEvent(tx as PrismaTransactionClient, {
            projectId: identity.projectId,
            requestId: identity.requestId ?? null,
            taskId: identity.taskId ?? null,
            runId: identity.taskRunId ?? null,
            type: "hook.executed",
            payload: eventPayload,
          })
        )
      } catch (err) {
        persistErrors.push(redactSecrets(err instanceof Error ? err.message : String(err)))
      }
    }

    if (persistErrors.length > 0 && !options.bestEffortPersistence) {
      // Surface persistence failure only for required hooks if caller wants strict persistence.
      if (policy.required && result.status === "pass") {
        result = {
          ...result,
          status: "block",
          reasonCode: "hook_persistence_error",
          reason: persistErrors.join("; ").slice(0, 500),
        }
      }
    }

    if (shouldCache) {
      store?.set(idempotencyKey, result)
    }
    return result
  }

  const runPromise = execute().finally(() => {
    if (useCache) store?.deleteInFlight(idempotencyKey)
  })
  if (useCache) store?.setInFlight(idempotencyKey, runPromise)
  return runPromise
}

export interface HookExecutionContext {
  store?: HookExecutionStore
  overrides?: PipelineHookOverrides
  policyOverrides?: HookPolicyOverrides
  hooksDir?: string
  db?: PrismaClient
  recordHookEvent?: (payload: Record<string, unknown>) => Promise<void>
  recordArtifact?: (ref: HookArtifactRef) => Promise<void>
  signal?: AbortSignal
}

export async function runBeforeTaskHook(
  ctx: HookExecutionContext,
  input: {
    identity: HookIdentity
    approvalStatus?: "approved" | "missing" | "not_required"
    dependencies: Array<{ key: string; state: string; satisfied?: boolean }>
    allowedFiles: readonly string[]
    scopeMode: "off" | "shadow" | "on"
    legacyScope: boolean
    baseCommit: string | null
    baseCommitPending?: boolean
    rulesMode: "off" | "shadow" | "on"
    runDir?: string
    manifestData?: Record<string, unknown>
  }
): Promise<HookResult> {
  return runLifecycleHook({
    hookId: "beforeTask",
    identity: input.identity,
    input: {
      approvalStatus: input.approvalStatus ?? "not_required",
      dependencies: input.dependencies,
      allowedFiles: input.allowedFiles,
      scopeMode: input.scopeMode,
      legacyScope: input.legacyScope,
      baseCommit: input.baseCommit,
      baseCommitPending: Boolean(input.baseCommitPending),
      rulesMode: input.rulesMode,
    },
    store: ctx.store,
    policyOverride: ctx.policyOverrides?.beforeTask,
    hooksDir: ctx.hooksDir,
    db: ctx.db,
    recordHookEvent: ctx.recordHookEvent,
    recordArtifact: ctx.recordArtifact,
    signal: ctx.signal,
    bestEffortPersistence: true,
    callback: async (cbCtx) => {
      if (input.approvalStatus === "missing") {
        return {
          status: "block",
          reasonCode: "approval_missing",
          reason: "Task requires an approved plan before execution",
        }
      }

      if (
        input.scopeMode === "on" &&
        !input.legacyScope &&
        !input.allowedFiles.some((f) => normalizeScopePath(f))
      ) {
        return {
          status: "block",
          reasonCode: "empty_file_scope",
          reason: "Empty allowedFiles scope for new enforced run",
        }
      }

      if (
        input.scopeMode === "on" &&
        !input.legacyScope &&
        !input.baseCommitPending &&
        !/^[a-f0-9]{40,64}$/i.test(input.baseCommit ?? "")
      ) {
        return {
          status: "block",
          reasonCode: "missing_base_commit",
          reason: "Missing immutable base commit for enforced scope",
        }
      }

      const artifactRefs: HookArtifactRef[] = []
      if (input.runDir) {
        const manifest = {
          schemaVersion: 1,
          identity: cbCtx.identity,
          baseCommit: input.baseCommit,
          baseCommitPending: Boolean(input.baseCommitPending),
          scopeMode: input.scopeMode,
          legacyScope: input.legacyScope,
          allowedFilesCount: input.allowedFiles.length,
          dependencies: input.dependencies,
          rulesMode: input.rulesMode,
          ...(input.manifestData
            ? (redactHookValue(input.manifestData) as Record<string, unknown>)
            : {}),
        }
        const written = await writeArtifactAtomic(
          input.runDir,
          "before-task-manifest.json",
          JSON.stringify(manifest, null, 2)
        )
        const ref: HookArtifactRef = {
          path: written.path,
          sha256: written.sha256,
          type: "application/json",
        }
        artifactRefs.push(ref)
        if (ctx.recordArtifact) await ctx.recordArtifact(ref)
      }

      if (ctx.overrides?.beforeTask) {
        const custom = await ctx.overrides.beforeTask(cbCtx)
        if (custom && custom.status !== "pass") return custom
        if (custom) {
          return {
            ...custom,
            artifactRefs: [...artifactRefs, ...(custom.artifactRefs ?? [])],
          }
        }
      }

      return {
        status: "pass",
        reasonCode: "ok",
        artifactRefs,
        evidence: {
          scopeMode: input.scopeMode,
          rulesMode: input.rulesMode,
          baseCommit: input.baseCommit,
        },
      }
    },
  })
}

export async function runBeforeStageHook(
  ctx: HookExecutionContext,
  input: {
    identity: HookIdentity
    role: string | undefined
    cli: string
    rulesMode: "off" | "shadow" | "on"
    hasSelectedContext: boolean
    hasLegacyRolePolicy: boolean
    expectsRolePolicy: boolean
    policyDigest: string | null
    permissionSnapshot?: PermissionSnapshot | null
    memoryManifestDigest?: string | null
    stageAttempt: number
    metadata?: Record<string, unknown>
  }
): Promise<HookResult> {
  return runLifecycleHook({
    hookId: "beforeStage",
    identity: {
      ...input.identity,
      actionId: `stage-attempt-${input.stageAttempt}`,
    },
    input: {
      role: input.role ?? null,
      cli: input.cli,
      rulesMode: input.rulesMode,
      policyDigest: input.policyDigest,
      permissionPolicyDigest: input.permissionSnapshot?.policyDigest ?? null,
      memoryManifestDigest: input.memoryManifestDigest ?? null,
      stageAttempt: input.stageAttempt,
      metadata: input.metadata ?? null,
    },
    store: ctx.store,
    policyOverride: ctx.policyOverrides?.beforeStage,
    hooksDir: ctx.hooksDir,
    db: ctx.db,
    recordHookEvent: ctx.recordHookEvent,
    recordArtifact: ctx.recordArtifact,
    signal: ctx.signal,
    bestEffortPersistence: true,
    callback: async (cbCtx) => {
      if (!input.role) {
        return {
          status: "block",
          reasonCode: "missing_role",
          reason: `missing role for required stage '${input.identity.stage ?? "unknown"}'`,
        }
      }
      if (
        input.permissionSnapshot &&
        input.permissionSnapshot.identity.role !== input.role
      ) {
        return {
          status: "block",
          reasonCode: "permission_role_mismatch",
          reason: "permission role snapshot mismatch",
        }
      }
      if (input.rulesMode === "on" && !input.hasSelectedContext) {
        return {
          status: "block",
          reasonCode: "required_policy_missing",
          reason: `missing frozen rules context for ${input.identity.stage ?? "stage"}/${input.role}`,
        }
      }
      if (input.expectsRolePolicy && !input.hasLegacyRolePolicy) {
        return {
          status: "block",
          reasonCode: "required_policy_missing",
          reason: `no frozen rules for role '${input.role}' in this run`,
        }
      }

      if (ctx.overrides?.beforeStage) {
        const custom = await ctx.overrides.beforeStage(cbCtx)
        if (custom) return custom
      }

      return {
        status: "pass",
        reasonCode: "ok",
        evidence: {
          role: input.role,
          cli: input.cli,
          rulesMode: input.rulesMode,
          policyDigest: input.policyDigest,
          memoryManifestDigest: input.memoryManifestDigest,
          effectiveCapabilities: input.permissionSnapshot?.effective ?? null,
        },
      }
    },
  })
}

export async function runBeforeRiskyActionHook(
  ctx: HookExecutionContext,
  input: {
    identity: HookIdentity
    actionId: string
    action: PlatformAction
    guard?: PermissionGuard
    now?: number
  }
): Promise<{ result: HookResult; permissionSnapshot?: PermissionSnapshot }> {
  let verifiedSnapshot: PermissionSnapshot | undefined
  const result = await runLifecycleHook({
    hookId: "beforeRiskyAction",
    identity: {
      ...input.identity,
      actionId: input.actionId,
    },
    input: {
      actionId: input.actionId,
      capability: input.action.capability,
      action: input.action.action,
      target: input.action.target,
      command: input.action.command,
      args: input.action.args,
      cwd: input.action.cwd,
      policyDigest: input.guard?.snapshot.policyDigest ?? null,
    },
    store: ctx.store,
    policyOverride: ctx.policyOverrides?.beforeRiskyAction,
    hooksDir: ctx.hooksDir,
    db: ctx.db,
    recordHookEvent: ctx.recordHookEvent,
    recordArtifact: ctx.recordArtifact,
    signal: ctx.signal,
    bestEffortPersistence: true,
    bypassDedupe: true,
    callback: async (cbCtx) => {
      if (input.guard) {
        const state = await input.guard.readCurrent()
        verifiedSnapshot = assertPlatformAction(
          input.guard.snapshot,
          state,
          input.action,
          input.now
        )
      }
      if (ctx.overrides?.beforeRiskyAction) {
        const custom = await ctx.overrides.beforeRiskyAction(cbCtx)
        if (custom) return custom
      }
      return {
        status: "pass",
        reasonCode: "ok",
        evidence: {
          actionId: input.actionId,
          capability: input.action.capability,
          action: input.action.action,
          target: input.action.target,
          actionDigest: verifiedSnapshot?.actionDigest ?? null,
        },
      }
    },
  })

  return { result, permissionSnapshot: verifiedSnapshot }
}

export async function runBeforeVerificationHook(
  ctx: HookExecutionContext,
  input: {
    identity: HookIdentity
    mode: "scripted" | "agent"
    scripts: readonly string[]
    commands: readonly string[]
    verificationDir: string | null
    npmCli: string | null
    checkDirectoryAccessible?: (dir: string) => Promise<void>
    diffPaths?: readonly string[]
  }
): Promise<HookResult> {
  const environmentDescriptor = input.scripts
    .filter((s) => /(?:^|[:._-])integration(?:$|[:._-])/i.test(s))
    .map(() => ({ name: "DATABASE_URL_TEST", condition: "script-managed" as const }))

  return runLifecycleHook({
    hookId: "beforeVerification",
    identity: input.identity,
    input: {
      mode: input.mode,
      scripts: input.scripts,
      commands: input.commands,
      verificationDir: input.verificationDir,
      hasNpmCli: Boolean(input.npmCli),
      environmentDescriptor,
      diffPaths: input.diffPaths ?? [],
    },
    store: ctx.store,
    policyOverride: ctx.policyOverrides?.beforeVerification,
    hooksDir: ctx.hooksDir,
    db: ctx.db,
    recordHookEvent: ctx.recordHookEvent,
    recordArtifact: ctx.recordArtifact,
    signal: ctx.signal,
    bestEffortPersistence: true,
    callback: async (cbCtx) => {
      if (input.mode === "scripted") {
        if (!input.npmCli) {
          return {
            status: "block",
            reasonCode: "missing_npm_cli",
            reason: "npm not found next to the Node binary running the worker",
          }
        }
        if (!input.verificationDir) {
          return {
            status: "block",
            reasonCode: "missing_verification_dir",
            reason: "Verification directory could not be resolved",
          }
        }
        if (input.checkDirectoryAccessible) {
          await input.checkDirectoryAccessible(input.verificationDir)
        }
      }

      if (ctx.overrides?.beforeVerification) {
        const custom = await ctx.overrides.beforeVerification(cbCtx)
        if (custom) return custom
      }

      return {
        status: "pass",
        reasonCode: "ok",
        evidence: {
          mode: input.mode,
          checks: input.mode === "scripted" ? input.scripts : input.commands,
          environmentDescriptor,
          actualScriptTimeoutMs: VERIFICATION_SCRIPT_TIMEOUT_MS,
        },
      }
    },
  })
}

export async function runBeforeHandoffHook(
  ctx: HookExecutionContext,
  input: {
    identity: HookIdentity
    verdictOk: boolean
    verdictReason?: string
    verdictDetail?: string
    artifacts: ReadonlyArray<{ path: string; sha256: string }>
    expectedIdentity?: HookIdentity
    receiptRegistration?: { sha256: string }
    receiptDir?: string
    receipts?: readonly VerificationReceipt[]
    receiptBinding?: ReceiptBinding
    revision?: { baseCommit?: string | null; inputTreeHash?: string | null }
  }
): Promise<HookResult> {
  return runLifecycleHook({
    hookId: "beforeHandoff",
    identity: input.identity,
    input: {
      verdictOk: input.verdictOk,
      verdictReason: input.verdictReason ?? null,
      artifacts: input.artifacts,
      receiptSha256: input.receiptRegistration?.sha256 ?? null,
      revision: input.revision ?? null,
    },
    store: ctx.store,
    policyOverride: ctx.policyOverrides?.beforeHandoff,
    hooksDir: ctx.hooksDir,
    db: ctx.db,
    recordHookEvent: ctx.recordHookEvent,
    recordArtifact: ctx.recordArtifact,
    signal: ctx.signal,
    bestEffortPersistence: true,
    callback: async (cbCtx) => {
      if (!input.verdictOk) {
        return {
          status: "block",
          reasonCode: input.verdictReason ?? "handoff_rejected",
          reason: input.verdictDetail ?? "Handoff verification failed",
        }
      }

      if (input.expectedIdentity) {
        const e = input.expectedIdentity
        if (
          e.projectId !== cbCtx.identity.projectId ||
          (e.taskId ?? null) !== cbCtx.identity.taskId ||
          (e.requestId ?? null) !== cbCtx.identity.requestId ||
          (e.taskRunId ?? null) !== cbCtx.identity.taskRunId ||
          (e.agentRunId ?? null) !== cbCtx.identity.agentRunId ||
          (e.stage ?? null) !== cbCtx.identity.stage
        ) {
          return {
            status: "block",
            reasonCode: "handoff_identity_mismatch",
            reason: "Handoff identity mismatch",
          }
        }
      }

      if (input.receiptRegistration && input.receiptDir && input.receipts) {
        const ok = await verifyRegisteredReceipts(
          input.receiptDir,
          input.receiptRegistration,
          input.receipts
        )
        if (!ok) {
          return {
            status: "block",
            reasonCode: "receipt_integrity_failed",
            reason: "Registered verification receipts failed integrity check",
          }
        }
      }

      if (ctx.overrides?.beforeHandoff) {
        const custom = await ctx.overrides.beforeHandoff(cbCtx)
        if (custom) return custom
      }

      return {
        status: "pass",
        reasonCode: "ok",
        evidence: {
          artifactCount: input.artifacts.length,
          receiptHash: input.receiptRegistration?.sha256 ?? null,
        },
      }
    },
  })
}

export interface CapturedMemoryCandidate {
  id: string
  projectId: string
  taskId: string | null
  taskRunId: string | null
  agentRunId: string | null
  stage: string | null
  kind: string
  summary: string
  evidenceRefs: string[]
  status: "candidate"
  promoted: false
  capturedAt: string
}

function normalizeCandidate(
  raw: unknown,
  meta: {
    projectId: string
    taskId: string | null
    taskRunId: string | null
    agentRunId: string | null
    stage: string | null
    capturedAt: string
  }
): CapturedMemoryCandidate | null {
  if (!raw || typeof raw !== "object") return null
  const obj = raw as Record<string, unknown>
  const summaryRaw =
    typeof obj.summary === "string"
      ? obj.summary
      : typeof obj.lesson === "string"
        ? obj.lesson
        : ""
  const summary = redactSecrets(summaryRaw).trim()
  if (!summary) return null
  const kindRaw =
    typeof obj.kind === "string" && obj.kind.trim() ? obj.kind.trim() : "lesson"
  const kind = redactSecrets(kindRaw).trim() || "lesson"
  const evidenceRefs = Array.isArray(obj.evidenceRefs)
    ? obj.evidenceRefs
        .filter((x): x is string => typeof x === "string")
        .map((x) => redactSecrets(x))
    : Array.isArray(obj.evidence)
      ? obj.evidence
          .filter((x): x is string => typeof x === "string")
          .map((x) => redactSecrets(x))
      : []
  const digest = createHash("sha256")
    .update(`${meta.projectId}:${kind}:${summary}`)
    .digest("hex")
    .slice(0, 12)
  return {
    id: `cand-${digest}`,
    projectId: meta.projectId,
    taskId: meta.taskId,
    taskRunId: meta.taskRunId,
    agentRunId: meta.agentRunId,
    stage: meta.stage,
    kind,
    summary,
    evidenceRefs,
    // Security invariant: afterTask never promotes or marks candidates accepted.
    status: "candidate",
    promoted: false,
    capturedAt: meta.capturedAt,
  }
}

export interface AfterTaskSummaryInput {
  identity: HookIdentity
  finalState: string
  codeStatus: "succeeded" | "failed" | "cancelled" | "needs_input"
  integrationStatus: "not_run" | "integrated" | "failed"
  deploymentStatus: "not_run" | "deployed" | "skipped" | "failed"
  reason?: string
  artifactsRoot: string
  agentRuns?: ReadonlyArray<{ id: string; stage: string }>
  summaryDir?: string
}

/**
 * Runs at terminal attempt completion/failure. Upserts run summary and captures
 * unpromoted memory candidates; never promotes memory and never flips task verdict.
 */
export async function runAfterTaskHook(
  ctx: HookExecutionContext,
  input: AfterTaskSummaryInput
): Promise<HookResult> {
  try {
    return await runLifecycleHook({
      hookId: "afterTask",
      identity: input.identity,
      input: {
        finalState: input.finalState,
        codeStatus: input.codeStatus,
        integrationStatus: input.integrationStatus,
        deploymentStatus: input.deploymentStatus,
        reason: input.reason ?? null,
        agentRunIds: input.agentRuns?.map((a) => a.id) ?? [],
      },
      store: ctx.store,
      policyOverride: ctx.policyOverrides?.afterTask,
      hooksDir: ctx.hooksDir,
      db: ctx.db,
      recordHookEvent: ctx.recordHookEvent,
      recordArtifact: ctx.recordArtifact,
      signal: ctx.signal,
      bestEffortPersistence: true,
      callback: async (cbCtx) => {
        const capturedAt = new Date().toISOString()
        const candidatesMap = new Map<string, CapturedMemoryCandidate>()
        const collect = (rawList: unknown[], agentRunId: string | null, stage: string | null) => {
          for (const item of rawList) {
            const norm = normalizeCandidate(item, {
              projectId: cbCtx.identity.projectId,
              taskId: cbCtx.identity.taskId ?? null,
              taskRunId: cbCtx.identity.taskRunId ?? null,
              agentRunId,
              stage,
              capturedAt,
            })
            if (norm && !candidatesMap.has(norm.id)) {
              candidatesMap.set(norm.id, norm)
            }
          }
        }

        if (cbCtx.identity.taskId && input.agentRuns?.length) {
          for (const agentRun of input.agentRuns) {
            try {
              const outDir = assertSafeArtifactPath(
                input.artifactsRoot,
                `${cbCtx.identity.taskId}/${agentRun.id}/out`
              )
              const art = await readArtifact(outDir, "memory-candidates.json")
              const parsed: unknown = JSON.parse(art.content)
              const list = Array.isArray(parsed)
                ? parsed
                : typeof parsed === "object" &&
                    parsed !== null &&
                    Array.isArray((parsed as { candidates?: unknown[] }).candidates)
                  ? (parsed as { candidates: unknown[] }).candidates
                  : []
              collect(list, agentRun.id, agentRun.stage)
            } catch {
              // Optional artifact: absent or unreadable candidate file does not fail task.
            }
          }
        }

        let customResult: HookCallbackResult | undefined
        if (ctx.overrides?.afterTask) {
          const custom = await ctx.overrides.afterTask(cbCtx)
          if (custom) {
            customResult = custom
            if (Array.isArray(custom.evidence?.candidates)) {
              collect(custom.evidence.candidates, null, null)
            }
            if (custom.status !== "pass") {
              return {
                ...custom,
                status: "fail",
              }
            }
          }
        }

        const candidates = [...candidatesMap.values()]
        const artifactRefs: HookArtifactRef[] = [...(customResult?.artifactRefs ?? [])]
        const targetDir =
          input.summaryDir ??
          (cbCtx.identity.taskId && cbCtx.identity.taskRunId
            ? assertSafeArtifactPath(
                input.artifactsRoot,
                `${cbCtx.identity.taskId}/runs/${cbCtx.identity.taskRunId}`
              )
            : cbCtx.identity.requestId
              ? assertSafeArtifactPath(
                  input.artifactsRoot,
                  `planning/${cbCtx.identity.requestId}`
                )
              : undefined)

        if (targetDir) {
          const summaryDoc = {
            schemaVersion: 1,
            identity: cbCtx.identity,
            finalState: input.finalState,
            codeStatus: input.codeStatus,
            integrationStatus: input.integrationStatus,
            deploymentStatus: input.deploymentStatus,
            ...(input.reason ? { reason: redactSecrets(input.reason).slice(0, 500) } : {}),
            candidateCount: candidates.length,
            promoted: false,
            updatedAt: capturedAt,
          }
          const summaryWrite = await writeArtifactAtomic(
            targetDir,
            "after-task-summary.json",
            JSON.stringify(summaryDoc, null, 2)
          )
          const summaryRef: HookArtifactRef = {
            path: summaryWrite.path,
            sha256: summaryWrite.sha256,
            type: "application/json",
          }
          artifactRefs.push(summaryRef)
          if (ctx.recordArtifact) await ctx.recordArtifact(summaryRef)

          if (candidates.length > 0) {
            const candWrite = await writeArtifactAtomic(
              targetDir,
              "memory-candidates.json",
              JSON.stringify(
                {
                  schemaVersion: 1,
                  projectId: cbCtx.identity.projectId,
                  taskId: cbCtx.identity.taskId ?? null,
                  taskRunId: cbCtx.identity.taskRunId ?? null,
                  promoted: false,
                  candidates,
                },
                null,
                2
              )
            )
            const candRef: HookArtifactRef = {
              path: candWrite.path,
              sha256: candWrite.sha256,
              type: "application/json",
            }
            artifactRefs.push(candRef)
            if (ctx.recordArtifact) await ctx.recordArtifact(candRef)

            if (ctx.db) {
              await ctx.db
                .$transaction((tx) =>
                  recordEvent(tx as PrismaTransactionClient, {
                    projectId: cbCtx.identity.projectId,
                    requestId: cbCtx.identity.requestId ?? null,
                    taskId: cbCtx.identity.taskId ?? null,
                    runId: cbCtx.identity.taskRunId ?? null,
                    type: "memory.candidates_captured",
                    payload: {
                      count: candidates.length,
                      promoted: false,
                      artifactPath: candWrite.path,
                      sha256: candWrite.sha256,
                    },
                  })
                )
                .catch(() => undefined)
            }
          }
        }

        return {
          status: "pass",
          reasonCode: "ok",
          artifactRefs,
          evidence: {
            codeStatus: input.codeStatus,
            integrationStatus: input.integrationStatus,
            deploymentStatus: input.deploymentStatus,
            candidateCount: candidates.length,
            promoted: false,
          },
        }
      },
    })
  } catch (err) {
    // Summary/candidate failure must never reject or alter the task's verdict.
    const msg = redactSecrets(err instanceof Error ? err.message : String(err)).slice(0, 500)
    return {
      hookId: "afterTask",
      hookVersion: LIFECYCLE_HOOK_VERSION,
      identity: normalizeHookIdentity(input.identity),
      inputDigest: computeHookDigest({ finalState: input.finalState }),
      idempotencyKey: `afterTask:v${LIFECYCLE_HOOK_VERSION}:fallback`,
      status: "fail",
      reasonCode: "summary_error",
      reason: msg,
      attempts: 1,
      durationMs: 0,
      timedOut: false,
      required: false,
      deduplicated: false,
      executedAt: new Date().toISOString(),
    }
  }
}

export async function runOnErrorHook(
  ctx: HookExecutionContext,
  input: {
    identity: HookIdentity
    error: unknown
    controlState?: string | null
    killResult?: string
    unknownSideEffect?: boolean
    skipProcessCleanup?: boolean
    checkpoint?: { stage?: string | null; baseCommit?: string | null; treeHash?: string | null }
    cleanupOwnedProcess?: () => Promise<string>
  }
): Promise<HookResult> {
  const errMessage = safeErrorMessage(input.error)
  const sideEffectUnknown =
    Boolean(input.unknownSideEffect) || isUnknownSideEffectError(input.error)

  const hookResult = await runLifecycleHook({
    hookId: "onError",
    identity: input.identity,
    input: {
      error: errMessage,
      controlState: input.controlState ?? null,
      killResult: input.killResult ?? null,
      unknownSideEffect: sideEffectUnknown,
      checkpoint: input.checkpoint ?? null,
    },
    store: ctx.store,
    policyOverride: ctx.policyOverrides?.onError,
    hooksDir: ctx.hooksDir,
    db: ctx.db,
    recordHookEvent: ctx.recordHookEvent,
    recordArtifact: ctx.recordArtifact,
    signal: ctx.signal,
    bestEffortPersistence: true,
    callback: async (cbCtx) => {
      let killStatus = input.killResult ?? "not_running"
      if (!input.skipProcessCleanup) {
        if (cbCtx.identity.agentRunId && input.cleanupOwnedProcess && !input.killResult) {
          try {
            killStatus = await input.cleanupOwnedProcess()
          } catch {
            killStatus = "kill_failed"
          }
        } else if (cbCtx.identity.agentRunId && ctx.db && !input.killResult && !input.cleanupOwnedProcess) {
          try {
            const canQuery =
              typeof (ctx.db as unknown as { aiOfficeAgentRun?: { findUnique?: unknown } })
                .aiOfficeAgentRun?.findUnique === "function"
            killStatus = canQuery
              ? await killOwnedProcessTree(ctx.db, cbCtx.identity.agentRunId)
              : "not_running"
          } catch {
            killStatus = "kill_failed"
          }
        }
      }

      let recoveryDecision: HookRecoveryDecision
      let reasonCode: string
      let requiresReconcile = false

      if (killStatus === "kill_failed") {
        recoveryDecision = "defer_to_reaper"
        reasonCode = "process_kill_failed"
      } else if (sideEffectUnknown) {
        recoveryDecision = "reconcile"
        reasonCode = "reconcile_required"
        requiresReconcile = true
      } else if (
        input.controlState === "PAUSE_REQUESTED" ||
        input.controlState === "PAUSED" ||
        input.controlState === "CANCEL_REQUESTED" ||
        input.controlState === "CANCELLED"
      ) {
        recoveryDecision = "preserve_control"
        reasonCode = "control_interrupt"
      } else if (isTransientHookError(input.error)) {
        recoveryDecision = "retry_safe"
        reasonCode = "transient_error"
      } else {
        recoveryDecision = "abort"
        reasonCode = "error_recorded"
      }

      if (ctx.overrides?.onError) {
        const custom = await ctx.overrides.onError(cbCtx)
        if (custom) {
          // Never allow custom callback to mask unknown side effect or kill_failed reaper ownership.
          if (killStatus === "kill_failed") {
            return {
              ...custom,
              requiresReconcile: sideEffectUnknown,
              recoveryDecision: "defer_to_reaper",
              reasonCode: "process_kill_failed",
            }
          }
          if (sideEffectUnknown) {
            return {
              ...custom,
              requiresReconcile: true,
              recoveryDecision: "reconcile",
              reasonCode: "reconcile_required",
            }
          }
          return {
            ...custom,
            requiresReconcile: false,
          }
        }
      }

      return {
        status: requiresReconcile || killStatus === "kill_failed" ? "fail" : "pass",
        reasonCode,
        reason: errMessage,
        requiresReconcile,
        recoveryDecision,
        evidence: {
          processOwned: Boolean(cbCtx.identity.agentRunId) && !input.skipProcessCleanup,
          killStatus,
          checkpoint: input.checkpoint ?? null,
          controlState: input.controlState ?? null,
        },
      }
    },
  })

  // requiresReconcile reflects only the original error, even if the onError hook itself timed out/failed.
  return {
    ...hookResult,
    requiresReconcile: sideEffectUnknown,
    ...(sideEffectUnknown ? { recoveryDecision: "reconcile" as const } : {}),
  }
}

export function safeHookDir(artifactsRoot: string, rel: string): string | undefined {
  try {
    return path.resolve(assertSafeArtifactPath(artifactsRoot, rel))
  } catch {
    return undefined
  }
}
