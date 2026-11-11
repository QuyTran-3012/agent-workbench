import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process"
import { randomUUID } from "node:crypto"
import { EventEmitter } from "node:events"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { AdapterOutputFrame, AdapterRequest } from "../contracts"
import {
  ProtocolFrameError,
  isProcessStillAlive,
  resolveBrowserProfileDir,
  resolvePythonExecutable,
  resolveStagingDir,
  spawnAdapterSubprocess,
  terminateOwnedProcessTree,
} from "./protocol"

function makeTestRequest(
  stagingDir: string,
  overrides: Partial<AdapterRequest> = {}
): AdapterRequest {
  return {
    protocolVersion: "1.0.0",
    source: "prompts-chat",
    mode: "check_new",
    batchId: "test-batch",
    runId: "test-run",
    leaseToken: "valid-lease-token-12345",
    limits: { maxItems: 1, maxPages: 1 },
    cursor: null,
    stagingDir,
    timeoutSec: 30,
    ...overrides,
  }
}

function makeProgressFrame(
  message: string,
  overrides: Partial<Extract<AdapterOutputFrame, { type: "progress" }>> = {}
): Extract<AdapterOutputFrame, { type: "progress" }> {
  return {
    protocolVersion: "1.0.0",
    type: "progress",
    source: "prompts-chat",
    runId: "test-run",
    emittedAt: "2026-11-11T12:00:00Z",
    phase: "discovery",
    counters: {
      discovered: 1,
      processed: 1,
      created: 1,
      updated: 0,
      unchanged: 0,
      needsReview: 0,
      mediaReady: 0,
      mediaPending: 0,
      mediaMissing: 0,
      mediaFailed: 0,
      errors: 0,
      restricted: 0,
    },
    message,
    ...overrides,
  }
}

function makePythonScriptSpawn(
  pythonBin: string,
  pyScript: string,
  onSpawn?: (child: ChildProcess) => void
): typeof spawn {
  const impl = (
    _cmd: string,
    _args: readonly string[],
    spawnOpts: SpawnOptions
  ): ChildProcess => {
    const child = spawn(pythonBin, ["-c", pyScript], spawnOpts)
    onSpawn?.(child)
    return child
  }
  return impl as unknown as typeof spawn
}

function makeMockSubprocess(
  killImpl?: (
    proc: EventEmitter & {
      exitCode: number | null
      signalCode: NodeJS.Signals | null
      killed: boolean
    },
    sig?: NodeJS.Signals | number
  ) => boolean
) {
  const pause = vi.fn()
  const resume = vi.fn()
  const destroy = vi.fn()
  const stdout = Object.assign(new EventEmitter(), { pause, resume, destroy })
  const stderr = new EventEmitter()
  const stdin = Object.assign(new EventEmitter(), {
    write: (_chunk: string, _enc: BufferEncoding, cb?: () => void) => {
      cb?.()
      return true
    },
    end: vi.fn(),
  })

  const emitter = new EventEmitter()
  const mockProc = Object.assign(emitter, {
    pid: undefined as number | undefined,
    exitCode: null as number | null,
    signalCode: null as NodeJS.Signals | null,
    killed: false,
    stdin,
    stdout,
    stderr,
    kill: (sig?: NodeJS.Signals | number) => {
      if (killImpl) {
        return killImpl(mockProc, sig)
      }
      return true
    },
  })

  return {
    mockProc: mockProc as unknown as ChildProcess,
    emitter: mockProc,
    stdout,
    pause,
    resume,
  }
}

describe("Prompt jobs protocol and subprocess spawner", () => {
  const tempRootsToClean: string[] = []
  const trackedPidsToClean: number[] = []

  afterEach(async () => {
    while (trackedPidsToClean.length > 0) {
      const pid = trackedPidsToClean.pop()!
      if (isProcessStillAlive(pid)) {
        await terminateOwnedProcessTree({ pid, graceMs: 50 })
      }
    }
    while (tempRootsToClean.length > 0) {
      const dir = tempRootsToClean.pop()!
      try {
        fs.rmSync(dir, { recursive: true, force: true })
      } catch {
        // ignore cleanup errors in temp dir
      }
    }
  })

  it("resolves python executable and safe directories", () => {
    const py = resolvePythonExecutable()
    expect(typeof py).toBe("string")
    expect(py.length).toBeGreaterThan(0)

    const tempRoot = path.join(os.tmpdir(), `proto-test-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("meigen", "run-123", tempRoot)
    expect(staging).toBe(path.join(tempRoot, "meigen", "run-123"))
    expect(fs.existsSync(staging)).toBe(true)

    const profile = resolveBrowserProfileDir("prompthero", tempRoot)
    expect(profile).toBe(path.join(tempRoot, "prompthero"))
    expect(fs.existsSync(profile)).toBe(true)

    expect(() => resolveStagingDir("../escape", "run-1", tempRoot)).toThrow()
    expect(() => resolveBrowserProfileDir("safe:colon", tempRoot)).toThrow()
  })

  it("spawns adapter subprocess and parses emitted output frames", async () => {
    const py = resolvePythonExecutable()
    const tempRoot = path.join(os.tmpdir(), `proto-spawn-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("prompts-chat", "test-run", tempRoot)

    const validRequest = makeTestRequest(staging)

    const receivedFrames: string[] = []
    const res = await spawnAdapterSubprocess({
      request: validRequest,
      pythonBin: py,
      onFrame: (frame) => {
        receivedFrames.push(frame.type)
      },
      timeoutMs: 15_000,
    })

    // Subprocess exitCode 0 or error code if network mock not provided, but frames must parse cleanly
    expect(Array.isArray(res.frames)).toBe(true)
    for (const frame of res.frames) {
      expect(["progress", "item", "checkpoint", "error", "log"]).toContain(
        frame.type
      )
    }
    expect(receivedFrames.length).toBe(res.frames.length)
  })

  it("terminates subprocess promptly when AbortSignal triggers", async () => {
    const py = resolvePythonExecutable()
    const tempRoot = path.join(os.tmpdir(), `proto-abort-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("prompthero", "test-run-abort", tempRoot)

    const controller = new AbortController()

    const request = makeTestRequest(staging, {
      source: "prompthero",
      runId: "test-run-abort",
      batchId: "test-batch-abort",
      limits: { maxItems: 100 },
      timeoutSec: 60,
    })

    const start = Date.now()
    const runPromise = spawnAdapterSubprocess({
      request,
      pythonBin: py,
      signal: controller.signal,
    })

    // Abort after 500ms
    setTimeout(() => {
      controller.abort()
    }, 500)

    const res = await runPromise
    const duration = Date.now() - start

    // Subprocess terminated well before the 60s timeout
    expect(duration).toBeLessThan(10_000)
    expect(res.signal).toBeDefined()
  })

  it("processes slow async onFrame callbacks strictly sequentially and drains final buffered frame before resolving", async () => {
    const py = resolvePythonExecutable()
    const tempRoot = path.join(os.tmpdir(), `proto-seq-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("prompts-chat", "test-run", tempRoot)

    const framesToEmit = [
      makeProgressFrame("frame-0"),
      makeProgressFrame("frame-1"),
      makeProgressFrame("frame-2"),
    ]
    const pyScript = [
      "import sys",
      "frames = " + JSON.stringify(framesToEmit.map((f) => JSON.stringify(f))),
      "sys.stdout.write(frames[0] + '\\n')",
      "sys.stdout.write('   \\t  \\r\\n')",
      "sys.stdout.write(frames[1] + '\\r\\n')",
      // Deliberately omit trailing newline on final frame to verify lineBuffer flush + drain
      "sys.stdout.write(frames[2])",
      "sys.stdout.flush()",
    ].join("\n")

    const delaysMs = [140, 100, 120]
    let inFlight = 0
    let maxConcurrent = 0
    let completedCount = 0
    const completedOrder: number[] = []

    const res = await spawnAdapterSubprocess({
      request: makeTestRequest(staging),
      pythonBin: py,
      spawnImpl: makePythonScriptSpawn(py, pyScript),
      onFrame: async (frame) => {
        inFlight += 1
        maxConcurrent = Math.max(maxConcurrent, inFlight)
        try {
          const msg = frame.type === "progress" ? (frame.message ?? "") : ""
          const idx = Number(msg.replace("frame-", ""))
          await new Promise((r) => setTimeout(r, delaysMs[idx] ?? 100))
          completedOrder.push(idx)
          completedCount += 1
        } finally {
          inFlight -= 1
        }
      },
    })

    expect(res.exitCode).toBe(0)
    expect(res.frames).toHaveLength(3)
    expect(maxConcurrent).toBe(1)
    expect(completedOrder).toEqual([0, 1, 2])
    expect(completedCount).toBe(3)
  })

  it("propagates async onFrame rejection fail-closed, skips remaining frames, and terminates subprocess", async () => {
    const py = resolvePythonExecutable()
    const tempRoot = path.join(os.tmpdir(), `proto-async-err-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("prompts-chat", "test-run", tempRoot)

    const framesToEmit = [
      makeProgressFrame("frame-0"),
      makeProgressFrame("frame-1"),
      makeProgressFrame("frame-2"),
    ]
    const pyScript = [
      "import sys, time",
      "frames = " + JSON.stringify(framesToEmit.map((f) => JSON.stringify(f))),
      "for f in frames:",
      "    sys.stdout.write(f + '\\n')",
      "sys.stdout.flush()",
      "time.sleep(15)",
    ].join("\n")

    let childPid: number | undefined
    const customSpawn = makePythonScriptSpawn(py, pyScript, (child) => {
      childPid = child.pid
      if (childPid) trackedPidsToClean.push(childPid)
    })

    let invokedCount = 0
    const boom = new Error("ASYNC_ONFRAME_FAILURE")
    const start = Date.now()

    await expect(
      spawnAdapterSubprocess({
        request: makeTestRequest(staging),
        pythonBin: py,
        spawnImpl: customSpawn,
        terminationGraceMs: 200,
        onFrame: async () => {
          invokedCount += 1
          await new Promise((r) => setTimeout(r, 20))
          throw boom
        },
      })
    ).rejects.toBe(boom)

    const elapsed = Date.now() - start
    expect(elapsed).toBeLessThan(4_000)
    expect(invokedCount).toBe(1)
    expect(childPid).toBeTypeOf("number")
    expect(isProcessStillAlive(childPid!)).toBe(false)
  })

  it("propagates synchronous onFrame throw fail-closed, skips remaining frames, and terminates subprocess", async () => {
    const py = resolvePythonExecutable()
    const tempRoot = path.join(os.tmpdir(), `proto-sync-err-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("prompts-chat", "test-run", tempRoot)

    const framesToEmit = [
      makeProgressFrame("frame-0"),
      makeProgressFrame("frame-1"),
      makeProgressFrame("frame-2"),
    ]
    const pyScript = [
      "import sys, time",
      "frames = " + JSON.stringify(framesToEmit.map((f) => JSON.stringify(f))),
      "for f in frames:",
      "    sys.stdout.write(f + '\\n')",
      "sys.stdout.flush()",
      "time.sleep(15)",
    ].join("\n")

    let childPid: number | undefined
    const customSpawn = makePythonScriptSpawn(py, pyScript, (child) => {
      childPid = child.pid
      if (childPid) trackedPidsToClean.push(childPid)
    })

    let invokedCount = 0
    const boom = new Error("SYNC_ONFRAME_FAILURE")
    const start = Date.now()

    await expect(
      spawnAdapterSubprocess({
        request: makeTestRequest(staging),
        pythonBin: py,
        spawnImpl: customSpawn,
        terminationGraceMs: 200,
        onFrame: () => {
          invokedCount += 1
          throw boom
        },
      })
    ).rejects.toBe(boom)

    const elapsed = Date.now() - start
    expect(elapsed).toBeLessThan(4_000)
    expect(invokedCount).toBe(1)
    expect(childPid).toBeTypeOf("number")
    expect(isProcessStillAlive(childPid!)).toBe(false)
  })

  it("rejects fail-closed with ProtocolFrameError on malformed JSON output line and redacts secrets", async () => {
    const py = resolvePythonExecutable()
    const tempRoot = path.join(os.tmpdir(), `proto-malformed-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("prompts-chat", "test-run", tempRoot)

    const pyScript = [
      "import sys, time",
      "sys.stdout.write('{not-valid-json https://example.com/auth?access_token=topsecret999\\n')",
      "sys.stdout.flush()",
      "time.sleep(15)",
    ].join("\n")

    let childPid: number | undefined
    const customSpawn = makePythonScriptSpawn(py, pyScript, (child) => {
      childPid = child.pid
      if (childPid) trackedPidsToClean.push(childPid)
    })

    const onFrame = vi.fn()
    const start = Date.now()

    let caught: unknown
    try {
      await spawnAdapterSubprocess({
        request: makeTestRequest(staging),
        pythonBin: py,
        spawnImpl: customSpawn,
        terminationGraceMs: 200,
        onFrame,
      })
    } catch (err) {
      caught = err
    }

    const elapsed = Date.now() - start
    expect(elapsed).toBeLessThan(4_000)
    expect(caught).toBeInstanceOf(ProtocolFrameError)
    expect((caught as ProtocolFrameError).code).toBe("MALFORMED_OUTPUT_FRAME")
    expect((caught as ProtocolFrameError).message).not.toContain("topsecret999")
    expect((caught as ProtocolFrameError).message).toContain("[REDACTED]")
    expect(onFrame).not.toHaveBeenCalled()
    expect(childPid).toBeTypeOf("number")
    expect(isProcessStillAlive(childPid!)).toBe(false)
  })

  it("rejects fail-closed with ProtocolFrameError on schema-invalid JSON frame and ignores subsequent frames", async () => {
    const py = resolvePythonExecutable()
    const tempRoot = path.join(os.tmpdir(), `proto-invalid-schema-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("prompts-chat", "test-run", tempRoot)

    const badFrameJson = JSON.stringify({
      protocolVersion: "1.0.0",
      type: "progress",
      source: "prompts-chat",
      runId: "bad:run:id",
      emittedAt: "2026-11-11T12:00:00Z",
      phase: "discovery",
      counters: {},
    })
    const trailingValidJson = JSON.stringify(makeProgressFrame("after-invalid"))

    const pyScript = [
      "import sys, time",
      `sys.stdout.write(${JSON.stringify(badFrameJson)} + '\\n')`,
      `sys.stdout.write(${JSON.stringify(trailingValidJson)} + '\\n')`,
      "sys.stdout.flush()",
      "time.sleep(15)",
    ].join("\n")

    let childPid: number | undefined
    const customSpawn = makePythonScriptSpawn(py, pyScript, (child) => {
      childPid = child.pid
      if (childPid) trackedPidsToClean.push(childPid)
    })

    const onFrame = vi.fn()
    const start = Date.now()

    let caught: unknown
    try {
      await spawnAdapterSubprocess({
        request: makeTestRequest(staging),
        pythonBin: py,
        spawnImpl: customSpawn,
        terminationGraceMs: 200,
        onFrame,
      })
    } catch (err) {
      caught = err
    }

    const elapsed = Date.now() - start
    expect(elapsed).toBeLessThan(4_000)
    expect(caught).toBeInstanceOf(ProtocolFrameError)
    expect((caught as ProtocolFrameError).code).toBe("INVALID_OUTPUT_FRAME")
    expect(onFrame).not.toHaveBeenCalled()
    expect(childPid).toBeTypeOf("number")
    expect(isProcessStillAlive(childPid!)).toBe(false)
  })

  it("applies stdout backpressure when pending frames reach maxPendingFrames and resumes below half watermark", async () => {
    const tempRoot = path.join(os.tmpdir(), `proto-backpressure-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("prompts-chat", "test-run", tempRoot)

    const { mockProc, emitter, stdout, pause, resume } = makeMockSubprocess()

    const gates: Array<() => void> = []
    const processedMessages: string[] = []

    const runPromise = spawnAdapterSubprocess({
      request: makeTestRequest(staging),
      maxPendingFrames: 4,
      spawnImpl: (() => mockProc) as unknown as typeof spawn,
      onFrame: async (frame) => {
        await new Promise<void>((resolveGate) => {
          gates.push(resolveGate)
        })
        if (frame.type === "progress" && frame.message) {
          processedMessages.push(frame.message)
        }
      },
    })

    const chunk =
      [0, 1, 2, 3]
        .map((i) => JSON.stringify(makeProgressFrame(`bp-${i}`)))
        .join("\n") + "\n"
    stdout.emit("data", Buffer.from(chunk, "utf-8"))

    expect(pause).toHaveBeenCalledTimes(1)
    expect(resume).not.toHaveBeenCalled()

    await Promise.resolve()
    expect(gates).toHaveLength(1)

    // Release frame 0 (queue 4 -> 3) and frame 1 (queue 3 -> 2): still >= floor(4/2)=2
    gates.shift()!()
    await new Promise((r) => setTimeout(r, 0))
    expect(resume).not.toHaveBeenCalled()

    gates.shift()!()
    await new Promise((r) => setTimeout(r, 0))
    expect(resume).not.toHaveBeenCalled()

    // Release frame 2 (queue 2 -> 1 < 2): must resume stdout
    gates.shift()!()
    await new Promise((r) => setTimeout(r, 0))
    expect(resume).toHaveBeenCalledTimes(1)

    // Release frame 3 and close mock process
    gates.shift()!()
    stdout.emit("end")
    emitter.exitCode = 0
    emitter.emit("exit", 0, null)
    emitter.emit("close", 0, null)

    const res = await runPromise
    expect(res.exitCode).toBe(0)
    expect(processedMessages).toEqual(["bp-0", "bp-1", "bp-2", "bp-3"])
  })

  it("escalates to SIGKILL when child sets proc.killed = true on SIGTERM but ignores exit", async () => {
    const tempRoot = path.join(os.tmpdir(), `proto-sigterm-ignore-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("prompts-chat", "test-run", tempRoot)

    const receivedSignals: string[] = []
    const { mockProc } = makeMockSubprocess((proc, sig) => {
      const signalName = String(sig ?? "SIGTERM")
      receivedSignals.push(signalName)
      // Reproduces real Node ChildProcess behavior: proc.killed turns true immediately on SIGTERM
      // even though the child ignores SIGTERM and never emits "exit".
      proc.killed = true
      if (signalName === "SIGKILL") {
        queueMicrotask(() => {
          proc.signalCode = "SIGKILL"
          proc.emit("exit", null, "SIGKILL")
          proc.emit("close", null, "SIGKILL")
        })
      }
      return true
    })

    const controller = new AbortController()
    const runPromise = spawnAdapterSubprocess({
      request: makeTestRequest(staging),
      signal: controller.signal,
      terminationGraceMs: 80,
      spawnImpl: (() => mockProc) as unknown as typeof spawn,
    })

    setTimeout(() => {
      controller.abort()
    }, 20)

    const res = await runPromise
    expect(receivedSignals).toEqual(["SIGTERM", "SIGKILL"])
    expect(res.signal).toBe("SIGKILL")
  })

  it("cleans up real OS parent and grandchild process tree holding stdout open on abort", async () => {
    const py = resolvePythonExecutable()
    const tempRoot = path.join(os.tmpdir(), `proto-tree-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("prompts-chat", "test-run", tempRoot)

    const readyTemplate = makeProgressFrame("grandchild:__PID__")
    const pyScript = [
      "import json, subprocess, sys, time",
      'child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(15)"])',
      `frame = ${JSON.stringify(readyTemplate)}`,
      'frame["message"] = f"grandchild:{child.pid}"',
      "sys.stdout.write(json.dumps(frame) + '\\n')",
      "sys.stdout.flush()",
      "time.sleep(15)",
    ].join("\n")

    let parentPid: number | undefined
    let grandchildPid: number | undefined
    const controller = new AbortController()

    const customSpawn = makePythonScriptSpawn(py, pyScript, (child) => {
      parentPid = child.pid
      if (parentPid) trackedPidsToClean.push(parentPid)
    })

    const start = Date.now()
    const res = await spawnAdapterSubprocess({
      request: makeTestRequest(staging),
      pythonBin: py,
      signal: controller.signal,
      terminationGraceMs: 250,
      spawnImpl: customSpawn,
      onFrame: (frame) => {
        if (frame.type === "progress" && frame.message?.startsWith("grandchild:")) {
          grandchildPid = Number(frame.message.split(":")[1])
          if (grandchildPid) trackedPidsToClean.push(grandchildPid)
          expect(isProcessStillAlive(parentPid!)).toBe(true)
          expect(isProcessStillAlive(grandchildPid)).toBe(true)
          controller.abort()
        }
      },
    })
    const duration = Date.now() - start

    expect(res).toBeDefined()
    expect(duration).toBeLessThan(4_000)
    expect(parentPid).toBeTypeOf("number")
    expect(grandchildPid).toBeTypeOf("number")
    expect(isProcessStillAlive(parentPid!)).toBe(false)
    expect(isProcessStillAlive(grandchildPid!)).toBe(false)

    // Extra OS-level verification via process.kill(pid, 0)
    expect(() => process.kill(parentPid!, 0)).toThrow()
    expect(() => process.kill(grandchildPid!, 0)).toThrow()
  })

  it("rejects fail-closed when stdout exceeds maxLineBytes without newline and terminates child", async () => {
    const py = resolvePythonExecutable()
    const tempRoot = path.join(os.tmpdir(), `proto-maxline-${randomUUID()}`)
    tempRootsToClean.push(tempRoot)
    const staging = resolveStagingDir("prompts-chat", "test-run", tempRoot)

    const pyScript = [
      "import sys, time",
      "sys.stdout.write('{\"flood\":\"' + ('x' * 4096))",
      "sys.stdout.flush()",
      "time.sleep(15)",
    ].join("\n")

    let childPid: number | undefined
    const customSpawn = makePythonScriptSpawn(py, pyScript, (child) => {
      childPid = child.pid
      if (childPid) trackedPidsToClean.push(childPid)
    })

    let caught: unknown
    try {
      await spawnAdapterSubprocess({
        request: makeTestRequest(staging),
        pythonBin: py,
        spawnImpl: customSpawn,
        maxLineBytes: 512,
        terminationGraceMs: 200,
      })
    } catch (err) {
      caught = err
    }

    expect(caught).toBeInstanceOf(ProtocolFrameError)
    expect((caught as ProtocolFrameError).code).toBe("INVALID_OUTPUT_FRAME")
    expect((caught as ProtocolFrameError).message).toContain("maxLineBytes")
    expect(childPid).toBeTypeOf("number")
    expect(isProcessStillAlive(childPid!)).toBe(false)
  })
})
