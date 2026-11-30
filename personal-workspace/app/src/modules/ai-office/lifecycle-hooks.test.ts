import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/server/db", () => ({ prisma: {} }))
vi.mock("./events", () => ({ recordEvent: vi.fn().mockResolvedValue({}) }))
vi.mock("./process", async (orig) => {
  const actual = await orig<typeof import("./process")>()
  return { ...actual, killOwnedProcessTree: vi.fn().mockResolvedValue("killed") }
})

import { recordEvent } from "./events"
import {
  CAPABILITIES,
  actionDigest,
  buildPermissionSnapshot,
  type PermissionState,
  type PlatformAction,
} from "./execution-permissions"
import { killOwnedProcessTree } from "./process"
import {
  DEFAULT_HOOK_POLICIES,
  HookBlockError,
  HookTransientError,
  UnknownSideEffectError,
  createHookExecutionStore,
  runAfterTaskHook,
  runBeforeHandoffHook,
  runBeforeRiskyActionHook,
  runBeforeStageHook,
  runBeforeTaskHook,
  runBeforeVerificationHook,
  runLifecycleHook,
  runOnErrorHook,
  type LifecycleHookId,
} from "./lifecycle-hooks"
import { VERIFICATION_SCRIPT_TIMEOUT_MS } from "./verification-output"

let tmpDir: string

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-office-hooks-test-"))
  vi.mocked(recordEvent).mockClear()
  vi.mocked(killOwnedProcessTree).mockReset().mockResolvedValue("killed")
})

afterEach(() => {
  vi.useRealTimers()
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

describe("lifecycle-hooks", () => {
  it.each([
    ["beforeTask", 30_000, "block"],
    ["beforeStage", 10_000, "block"],
    ["beforeRiskyAction", 5_000, "block"],
    ["beforeVerification", 10_000, "block"],
    ["beforeHandoff", 10_000, "block"],
    ["afterTask", 15_000, "fail"],
    ["onError", 15_000, "fail"],
  ] as const)(
    "enforces default timeout (%sms -> %s) with fake timers for %s",
    async (hookId: LifecycleHookId, expectedMs: number, expectedStatus: string) => {
      vi.useFakeTimers()
      expect(DEFAULT_HOOK_POLICIES[hookId].timeoutMs).toBe(expectedMs)
      let abortedInside = false
      const promise = runLifecycleHook({
        hookId,
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
        input: { check: hookId },
        callback: ({ signal }) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener("abort", () => {
              abortedInside = true
              reject(new Error("aborted by timeout"))
            })
          }),
      })

      await vi.advanceTimersByTimeAsync(expectedMs - 1)
      expect(abortedInside).toBe(false)

      await vi.advanceTimersByTimeAsync(1)
      const res = await promise
      expect(abortedInside).toBe(true)
      expect(res.timedOut).toBe(true)
      expect(res.status).toBe(expectedStatus)
      expect(res.reasonCode).toBe("hook_timeout")
      expect(res.attempts).toBe(1)
      if (hookId === "onError") {
        // The original error is not an unknown side effect, so a hook timeout alone must not demand reconcile.
        expect(res.requiresReconcile).not.toBe(true)
      }
    }
  )

  it.each([
    ["beforeTask", 2, 3],
    ["beforeStage", 2, 3],
    ["beforeVerification", 1, 2],
    ["afterTask", 3, 4],
    ["beforeRiskyAction", 0, 1],
    ["beforeHandoff", 0, 1],
    ["onError", 0, 1],
  ] as const)(
    "enforces bounded transient retries for %s (maxRetries=%s -> attempts=%s) with fake timers",
    async (hookId: LifecycleHookId, maxRetries: number, maxAttempts: number) => {
      vi.useFakeTimers()
      expect(DEFAULT_HOOK_POLICIES[hookId].maxRetries).toBe(maxRetries)
      let calls = 0
      const promise = runLifecycleHook({
        hookId,
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "verification" },
        input: { op: "retry-exhaust" },
        policyOverride: { retryDelayMs: 50 },
        callback: async () => {
          calls++
          throw new HookTransientError("temporary I/O glitch")
        },
      })

      for (let i = 0; i < maxRetries; i++) {
        await vi.advanceTimersByTimeAsync(50)
      }
      const res = await promise
      expect(calls).toBe(maxAttempts)
      expect(res.attempts).toBe(maxAttempts)
      expect(res.status).toBe(DEFAULT_HOOK_POLICIES[hookId].required ? "block" : "fail")
      expect(res.reasonCode).toBe("transient_io_error")
    }
  )

  it("succeeds on transient retry within bound and never retries policy block or unknown side effect", async () => {
    vi.useFakeTimers()
    let transientCalls = 0
    const retryOk = runLifecycleHook({
      hookId: "beforeStage",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
      input: { case: "succeeds-on-3rd" },
      policyOverride: { retryDelayMs: 40 },
      callback: async () => {
        transientCalls++
        if (transientCalls < 3) throw new HookTransientError("EAGAIN")
        return { status: "pass", reasonCode: "ok" }
      },
    })
    await vi.advanceTimersByTimeAsync(80)
    const okRes = await retryOk
    expect(okRes.status).toBe("pass")
    expect(okRes.attempts).toBe(3)

    let blockCalls = 0
    const blocked = await runLifecycleHook({
      hookId: "beforeStage",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
      input: { case: "policy-block" },
      callback: async () => {
        blockCalls++
        throw new HookBlockError("required rule missing", "required_policy_missing")
      },
    })
    expect(blockCalls).toBe(1)
    expect(blocked.status).toBe("block")
    expect(blocked.reasonCode).toBe("required_policy_missing")

    let unknownCalls = 0
    const unknownRes = await runLifecycleHook({
      hookId: "beforeTask",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1" },
      input: { case: "unknown-provision" },
      callback: async () => {
        unknownCalls++
        throw new UnknownSideEffectError("DB provision lost response")
      },
    })
    expect(unknownCalls).toBe(1)
    expect(unknownRes.status).toBe("block")
    expect(unknownRes.reasonCode).toBe("reconcile_required")
    expect(unknownRes.requiresReconcile).toBe(true)
    expect(unknownRes.recoveryDecision).toBe("reconcile")
  })

  it("deduplicates duplicate and concurrent invocations without duplicating events or artifacts", async () => {
    const store = createHookExecutionStore()
    const hooksDir = path.join(tmpDir, "hooks")
    const recordedEvents: Array<Record<string, unknown>> = []
    let callbackRuns = 0

    const makeCall = () =>
      runLifecycleHook({
        hookId: "beforeHandoff",
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", agentRunId: "ar-1", stage: "implementation" },
        input: { b: 2, a: 1 },
        store,
        hooksDir,
        recordHookEvent: async (payload) => {
          recordedEvents.push(payload)
        },
        callback: async () => {
          callbackRuns++
          await new Promise((r) => setTimeout(r, 5))
          return { status: "pass", reasonCode: "ok", evidence: { valid: true } }
        },
      })

    // Concurrent invocation
    const [first, second] = await Promise.all([makeCall(), makeCall()])
    expect(callbackRuns).toBe(1)
    expect(first.status).toBe("pass")
    expect(second.status).toBe("pass")
    expect(second.deduplicated).toBe(true)
    expect(recordedEvents).toHaveLength(1)

    // Subsequent invocation with reversed object key order produces identical key and deduplicates
    const third = await runLifecycleHook({
      hookId: "beforeHandoff",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", agentRunId: "ar-1", stage: "implementation" },
      input: { a: 1, b: 2 },
      store,
      hooksDir,
      recordHookEvent: async (payload) => {
        recordedEvents.push(payload)
      },
      callback: async () => {
        callbackRuns++
        return { status: "pass", reasonCode: "ok" }
      },
    })
    expect(callbackRuns).toBe(1)
    expect(third.deduplicated).toBe(true)
    expect(recordedEvents).toHaveLength(1)

    // Fresh store still deduplicates from persisted hook artifact on disk
    const freshStore = createHookExecutionStore()
    const fourth = await runLifecycleHook({
      hookId: "beforeHandoff",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", agentRunId: "ar-1", stage: "implementation" },
      input: { a: 1, b: 2 },
      store: freshStore,
      hooksDir,
      recordHookEvent: async (payload) => {
        recordedEvents.push(payload)
      },
      callback: async () => {
        callbackRuns++
        return { status: "pass", reasonCode: "ok" }
      },
    })
    expect(callbackRuns).toBe(1)
    expect(fourth.deduplicated).toBe(true)
    expect(recordedEvents).toHaveLength(1)
  })

  it("does not hold DB transactions open across hook callback I/O", async () => {
    let inTx = false
    let txSeenDuringCallback = false
    const txEvents: Array<Record<string, unknown>> = []
    const db = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
        inTx = true
        try {
          return await cb({
            aiOfficeEvent: { create: vi.fn() },
          })
        } finally {
          inTx = false
        }
      }),
    } as unknown as PrismaClient

    const res = await runLifecycleHook({
      hookId: "beforeTask",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1" },
      input: { step: "tx-check" },
      db,
      callback: async () => {
        txSeenDuringCallback = inTx
        txEvents.push({ inTx })
        return { status: "pass", reasonCode: "ok" }
      },
    })

    expect(res.status).toBe("pass")
    expect(txSeenDuringCallback).toBe(false)
    expect(txEvents).toEqual([{ inTx: false }])
    expect((db as unknown as { $transaction: ReturnType<typeof vi.fn> }).$transaction).toHaveBeenCalledTimes(1)
  })

  it("beforeVerification separates preparation timeout from actual verification script timeout", async () => {
    vi.useFakeTimers()
    expect(VERIFICATION_SCRIPT_TIMEOUT_MS).toBe(15 * 60_000)
    expect(DEFAULT_HOOK_POLICIES.beforeVerification.timeoutMs).toBe(10_000)

    const okRes = await runBeforeVerificationHook(
      {},
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", agentRunId: "ar-1", stage: "verification" },
        mode: "scripted",
        scripts: ["lint", "test:integration"],
        commands: [],
        verificationDir: tmpDir,
        npmCli: "npm-cli.js",
      }
    )
    expect(okRes.status).toBe("pass")
    expect(okRes.evidence).toMatchObject({
      actualScriptTimeoutMs: VERIFICATION_SCRIPT_TIMEOUT_MS,
      environmentDescriptor: [{ name: "DATABASE_URL_TEST", condition: "script-managed" }],
    })

    const blockedPromise = runBeforeVerificationHook(
      {
        overrides: {
          beforeVerification: () => new Promise(() => undefined),
        },
      },
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", agentRunId: "ar-2", stage: "verification" },
        mode: "scripted",
        scripts: ["test"],
        commands: [],
        verificationDir: tmpDir,
        npmCli: "npm-cli.js",
      }
    )
    await vi.advanceTimersByTimeAsync(10_000)
    const blockedRes = await blockedPromise
    expect(blockedRes.status).toBe("block")
    expect(blockedRes.timedOut).toBe(true)
    expect(blockedRes.reasonCode).toBe("hook_timeout")
  })

  it("afterTask captures unpromoted memory candidates, strips forged accepted status, and swallows summary errors", async () => {
    const artifactsRoot = path.join(tmpDir, "artifacts")
    const outDir = path.join(artifactsRoot, "t1", "ar-1", "out")
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(
      path.join(outDir, "memory-candidates.json"),
      JSON.stringify([
        {
          kind: "quirk",
          summary: "Prisma orderBy desc then reverse",
          status: "accepted",
          promoted: true,
          evidenceRefs: ["pipeline.ts#L840"],
        },
      ])
    )

    const capturedEvents: Array<{ type: string; payload: Record<string, unknown> }> = []
    vi.mocked(recordEvent).mockImplementation(async (_tx, params) => {
      capturedEvents.push({ type: params.type, payload: params.payload ?? {} })
      return {} as never
    })
    const db = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    } as unknown as PrismaClient

    const res = await runAfterTaskHook(
      { db },
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1" },
        finalState: "COMPLETED",
        codeStatus: "succeeded",
        integrationStatus: "integrated",
        deploymentStatus: "skipped",
        artifactsRoot,
        agentRuns: [{ id: "ar-1", stage: "implementation" }],
      }
    )

    expect(res.status).toBe("pass")
    expect(res.evidence).toMatchObject({ candidateCount: 1, promoted: false })
    const saved = JSON.parse(
      fs.readFileSync(path.join(artifactsRoot, "t1", "runs", "r1", "memory-candidates.json"), "utf8")
    )
    expect(saved.promoted).toBe(false)
    expect(saved.candidates).toHaveLength(1)
    expect(saved.candidates[0]).toMatchObject({
      status: "candidate",
      promoted: false,
      summary: "Prisma orderBy desc then reverse",
    })
    expect(capturedEvents).toContainEqual(
      expect.objectContaining({
        type: "memory.candidates_captured",
        payload: expect.objectContaining({ count: 1, promoted: false }),
      })
    )

    const failedSummary = await runAfterTaskHook(
      {
        overrides: {
          afterTask: async () => {
            throw new Error("summary write failed")
          },
        },
      },
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r2" },
        finalState: "FAILED",
        codeStatus: "failed",
        integrationStatus: "not_run",
        deploymentStatus: "not_run",
        artifactsRoot,
      }
    )
    expect(failedSummary.status).toBe("fail")
    expect(failedSummary.reasonCode).toBe("hook_error")
  })

  it("onError cleans up only owned process, preserves reaper defer_to_reaper on kill_failed, and requires reconcile on unknown side effect", async () => {
    const db = {
      aiOfficeAgentRun: { findUnique: vi.fn() },
    } as unknown as PrismaClient

    const reconcileRes = await runOnErrorHook(
      { db },
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", agentRunId: "ar-owned", stage: "implementation" },
        error: new UnknownSideEffectError("ambiguous migration result"),
      }
    )
    expect(killOwnedProcessTree).toHaveBeenCalledTimes(1)
    expect(killOwnedProcessTree).toHaveBeenCalledWith(db, "ar-owned")
    expect(reconcileRes.recoveryDecision).toBe("reconcile")
    expect(reconcileRes.requiresReconcile).toBe(true)

    vi.mocked(killOwnedProcessTree).mockResolvedValueOnce("kill_failed")
    const reaperRes = await runOnErrorHook(
      { db },
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", agentRunId: "ar-stuck", stage: "implementation" },
        error: new Error("cancel requested"),
        controlState: "CANCEL_REQUESTED",
      }
    )
    expect(reaperRes.recoveryDecision).toBe("defer_to_reaper")
    expect(reaperRes.reasonCode).toBe("process_kill_failed")
  })

  it("beforeTask, beforeStage, beforeRiskyAction, and beforeHandoff reject invalid policy/identity cleanly", async () => {
    const emptyScope = await runBeforeTaskHook(
      {},
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1" },
        dependencies: [],
        allowedFiles: [],
        scopeMode: "on",
        legacyScope: false,
        baseCommit: "a".repeat(40),
        rulesMode: "off",
      }
    )
    expect(emptyScope.status).toBe("block")
    expect(emptyScope.reasonCode).toBe("empty_file_scope")

    const missingPolicy = await runBeforeStageHook(
      {},
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
        role: "developer",
        cli: "claude",
        rulesMode: "on",
        hasSelectedContext: false,
        hasLegacyRolePolicy: false,
        expectsRolePolicy: false,
        policyDigest: null,
        stageAttempt: 1,
      }
    )
    expect(missingPolicy.status).toBe("block")
    expect(missingPolicy.reasonCode).toBe("required_policy_missing")

    const { result: riskyDenied } = await runBeforeRiskyActionHook(
      {
        overrides: {
          beforeRiskyAction: async () => ({ status: "block", reasonCode: "denied_by_policy", reason: "blocked" }),
        },
      },
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "git" },
        actionId: "platform.commit",
        action: {
          capability: "git",
          action: "platform.commit",
          target: "ai-office/TASK-1",
          command: "commit-task",
          args: [],
          cwd: tmpDir,
        },
      }
    )
    expect(riskyDenied.status).toBe("block")

    const badHandoff = await runBeforeHandoffHook(
      {},
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", agentRunId: "ar-1", stage: "implementation" },
        verdictOk: true,
        artifacts: [],
        expectedIdentity: { projectId: "p1", taskId: "t1", taskRunId: "r1", agentRunId: "ar-WRONG", stage: "implementation" },
      }
    )
    expect(badHandoff.status).toBe("block")
    expect(badHandoff.reasonCode).toBe("handoff_identity_mismatch")
  })

  it("beforeRiskyAction never caches or dedupes and always re-verifies guard grants and returns fresh permissionSnapshot", async () => {
    const store = createHookExecutionStore()
    const hooksDir = path.join(tmpDir, "hooks-risky")
    const state: PermissionState = {
      policy: {
        schemaVersion: 1,
        projectId: "p1",
        taskId: "t1",
        actorId: "human",
        project: [...CAPABILITIES],
        task: [...CAPABILITIES],
      },
      grants: [],
      revoked: [],
    }
    const snapshot = buildPermissionSnapshot({
      identity: { projectId: "p1", taskId: "t1", actorId: "human", stage: "git", role: "platform" },
      requested: [...CAPABILITIES],
      system: CAPABILITIES,
      project: CAPABILITIES,
      role: CAPABILITIES,
      task: CAPABILITIES,
      state,
    })
    const action: PlatformAction = {
      capability: "git",
      action: "platform.commit",
      target: "ai-office/TASK-1",
      command: "commit-task",
      args: ["ai-office/TASK-1"],
      cwd: tmpDir,
    }
    const grantId = "grant-1"
    state.grants.push({
      schemaVersion: 1,
      projectId: "p1",
      taskId: "t1",
      actorId: "human",
      grantId,
      stage: "git",
      role: "platform",
      capability: "git",
      action: "platform.commit",
      target: "ai-office/TASK-1",
      actionDigest: actionDigest(snapshot, action),
      expiresAt: "2099-01-01T00:00:00Z",
    })
    const readCurrent = vi.fn(async () => state)
    const guard = {
      snapshot,
      readCurrent,
      action: { capability: action.capability, action: action.action, target: action.target },
    }

    const first = await runBeforeRiskyActionHook(
      { store, hooksDir },
      { identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "git" }, actionId: "platform.commit", action, guard }
    )
    expect(first.result.status).toBe("pass")
    expect(first.result.deduplicated).toBe(false)
    expect(first.permissionSnapshot?.grantRefs).toEqual([grantId])
    expect(readCurrent).toHaveBeenCalledTimes(1)

    const second = await runBeforeRiskyActionHook(
      { store, hooksDir },
      { identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "git" }, actionId: "platform.commit", action, guard }
    )
    expect(second.result.status).toBe("pass")
    expect(second.result.deduplicated).toBe(false)
    expect(second.permissionSnapshot?.grantRefs).toEqual([grantId])
    expect(readCurrent).toHaveBeenCalledTimes(2)

    state.revoked.push(grantId)
    const third = await runBeforeRiskyActionHook(
      { store, hooksDir },
      { identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "git" }, actionId: "platform.commit", action, guard }
    )
    expect(third.result.status).toBe("block")
    expect(third.result.reasonCode).toBe("permission_denied")
    expect(third.permissionSnapshot).toBeUndefined()
    expect(readCurrent).toHaveBeenCalledTimes(3)
  })

  it("caches pass and policy block results only, never timeout/hook_error/transient exhaustion; unknown side effects stay sticky", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    const store = createHookExecutionStore()
    const hooksDir = path.join(tmpDir, "hooks-cache")

    // 1. Timeout is never cached
    let timeoutCalls = 0
    const p1 = runLifecycleHook({
      hookId: "beforeStage",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
      input: { case: "timeout-no-cache" },
      store,
      hooksDir,
      policyOverride: { timeoutMs: 20 },
      callback: () => {
        timeoutCalls++
        return timeoutCalls === 1 ? new Promise(() => undefined) : Promise.resolve({ status: "pass", reasonCode: "ok" })
      },
    })
    let p1Settled = false
    void p1.then(
      () => {
        p1Settled = true
      },
      () => {
        p1Settled = true
      }
    )
    // The timer is registered after async store/fs work, so keep advancing until the hook settles.
    for (let i = 0; i < 200 && !p1Settled; i++) {
      await vi.advanceTimersByTimeAsync(20)
      await new Promise<void>((r) => setImmediate(r))
    }
    expect((await p1).reasonCode).toBe("hook_timeout")
    const afterTimeout = await runLifecycleHook({
      hookId: "beforeStage",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
      input: { case: "timeout-no-cache" },
      store,
      hooksDir,
      callback: async () => {
        timeoutCalls++
        return { status: "pass", reasonCode: "ok" }
      },
    })
    expect(afterTimeout.status).toBe("pass")
    expect(afterTimeout.deduplicated).toBe(false)
    expect(timeoutCalls).toBe(2)

    // 2. hook_error and exhausted transient failure are never cached
    let errCalls = 0
    const e1 = await runLifecycleHook({
      hookId: "beforeStage",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
      input: { case: "error-no-cache" },
      store,
      hooksDir,
      callback: async () => {
        errCalls++
        throw new Error("boom")
      },
    })
    expect(e1.reasonCode).toBe("hook_error")
    const e2 = await runLifecycleHook({
      hookId: "beforeStage",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
      input: { case: "error-no-cache" },
      store,
      hooksDir,
      callback: async () => {
        errCalls++
        throw new HookTransientError("EAGAIN")
      },
    })
    expect(e2.reasonCode).toBe("transient_io_error")
    const e3 = await runLifecycleHook({
      hookId: "beforeStage",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
      input: { case: "error-no-cache" },
      store,
      hooksDir,
      callback: async () => {
        errCalls++
        return { status: "pass", reasonCode: "ok" }
      },
    })
    expect(e3.status).toBe("pass")
    expect(errCalls).toBe(5) // 1 + 3 (transient) + 1

    // 3. Policy block IS cached
    let blockCalls = 0
    const b1 = await runLifecycleHook({
      hookId: "beforeStage",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "verification" },
      input: { case: "policy-block-cache" },
      store,
      hooksDir,
      callback: async () => {
        blockCalls++
        throw new HookBlockError("policy denied", "required_policy_missing")
      },
    })
    expect(b1.status).toBe("block")
    const b2 = await runLifecycleHook({
      hookId: "beforeStage",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "verification" },
      input: { case: "policy-block-cache" },
      store: createHookExecutionStore(),
      hooksDir,
      callback: async () => {
        blockCalls++
        return { status: "pass", reasonCode: "ok" }
      },
    })
    expect(b2.status).toBe("block")
    expect(b2.deduplicated).toBe(true)
    expect(blockCalls).toBe(1)

    // 4. Unknown side effect stays sticky
    let unknownCalls = 0
    const u1 = await runLifecycleHook({
      hookId: "beforeTask",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1" },
      input: { case: "unknown-sticky" },
      store,
      hooksDir,
      callback: async () => {
        unknownCalls++
        throw new UnknownSideEffectError("unconfirmed provision")
      },
    })
    expect(u1.requiresReconcile).toBe(true)
    const u2 = await runLifecycleHook({
      hookId: "beforeTask",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1" },
      input: { case: "unknown-sticky" },
      store: createHookExecutionStore(),
      hooksDir,
      callback: async () => {
        unknownCalls++
        return { status: "pass", reasonCode: "ok" }
      },
    })
    expect(u2.requiresReconcile).toBe(true)
    expect(u2.deduplicated).toBe(true)
    expect(unknownCalls).toBe(1)
  })

  it("beforeTask does not fire empty_file_scope or missing_base_commit when scopeMode is off", async () => {
    const res = await runBeforeTaskHook(
      {},
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1" },
        dependencies: [],
        allowedFiles: [],
        scopeMode: "off",
        legacyScope: false,
        baseCommit: null,
        rulesMode: "off",
      }
    )
    expect(res.status).toBe("pass")
  })

  it("onError handles throwing error toString safely and only sets requiresReconcile for original unknown side effect", async () => {
    vi.useFakeTimers()
    const badError = {
      toString() {
        throw new Error("toString exploded")
      },
    }
    const safeRes = await runOnErrorHook(
      {},
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
        error: badError,
      }
    )
    expect(safeRes.reason).toBe("unserializable error")
    expect(safeRes.requiresReconcile).toBe(false)

    // When onError itself times out on a normal Error, requiresReconcile must remain false
    const timeoutPromise = runOnErrorHook(
      {
        policyOverrides: { onError: { timeoutMs: 20 } },
        overrides: { onError: () => new Promise(() => undefined) },
      },
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
        error: new Error("ordinary crash"),
      }
    )
    await vi.advanceTimersByTimeAsync(20)
    const timedOutNormal = await timeoutPromise
    expect(timedOutNormal.timedOut).toBe(true)
    expect(timedOutNormal.requiresReconcile).toBe(false)
  })

  it("redacts secrets in hook reason, evidence, and memory candidate kind/evidenceRefs", async () => {
    const recorded: Array<Record<string, unknown>> = []
    const hookRes = await runLifecycleHook({
      hookId: "beforeStage",
      identity: { projectId: "p1", taskId: "t1", taskRunId: "r1", stage: "implementation" },
      input: { case: "redact" },
      recordHookEvent: async (payload) => {
        recorded.push(payload)
      },
      callback: async () => ({
        status: "block",
        reasonCode: "policy_block",
        reason: "failed with token=abc123supersecret",
        evidence: { detail: "failed with token=xyz987secretvalue", nested: ["token=nestedsecret1"] },
      }),
    })
    expect(hookRes.reason).not.toContain("abc123supersecret")
    expect(JSON.stringify(hookRes.evidence)).not.toContain("xyz987secretvalue")
    expect(JSON.stringify(hookRes.evidence)).not.toContain("nestedsecret1")
    expect(String(recorded[0].reason)).not.toContain("abc123supersecret")

    const artifactsRoot = path.join(tmpDir, "artifacts-redact")
    const outDir = path.join(artifactsRoot, "t1", "ar-1", "out")
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(
      path.join(outDir, "memory-candidates.json"),
      JSON.stringify([
        {
          kind: "token=kindsecret99",
          summary: "Lesson with token=summarysecret99",
          evidenceRefs: ["log: token=refsecret99"],
        },
      ])
    )
    await runAfterTaskHook(
      {},
      {
        identity: { projectId: "p1", taskId: "t1", taskRunId: "r1" },
        finalState: "COMPLETED",
        codeStatus: "succeeded",
        integrationStatus: "not_run",
        deploymentStatus: "not_run",
        artifactsRoot,
        agentRuns: [{ id: "ar-1", stage: "implementation" }],
      }
    )
    const saved = fs.readFileSync(
      path.join(artifactsRoot, "t1", "runs", "r1", "memory-candidates.json"),
      "utf8"
    )
    expect(saved).not.toContain("kindsecret99")
    expect(saved).not.toContain("summarysecret99")
    expect(saved).not.toContain("refsecret99")
  })
})
