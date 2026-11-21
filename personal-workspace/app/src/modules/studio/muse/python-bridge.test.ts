import { type ChildProcess, type spawn } from "node:child_process"
import { EventEmitter } from "node:events"
import * as fs from "node:fs"
import * as path from "node:path"
import { PassThrough, Writable } from "node:stream"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  DEFAULT_MAX_LINE_BYTES,
  DEFAULT_MAX_PENDING_FRAMES,
  type ExecFileFunction,
  findPersonalWorkspaceRoot,
  findRepoRoot,
  gracefulShutdownChild,
  isProcessStillAlive,
  isSafeTargetPid,
  pythonMuse,
  resolveMusePython,
  terminateProcessTree,
} from "./python-bridge"

type MockProcessOptions = {
  pid?: number
  exitCode?: number | null
}

type MockProcessHandle = {
  proc: ChildProcess
  stdinChunks: string[]
  emitJson: (obj: unknown) => void
  emitRaw: (raw: string) => void
  emitStderr: (raw: string) => void
  closeProcess: (code?: number) => void
}

function createMockProcess(options?: MockProcessOptions): MockProcessHandle {
  const emitter = new EventEmitter()
  const stdinChunks: string[] = []

  const stdin = new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      stdinChunks.push(chunk.toString())
      callback()
    },
  })

  const stdout = new PassThrough()
  const stderr = new PassThrough()

  const proc = Object.assign(emitter, {
    pid: options?.pid ?? 12345,
    exitCode: options?.exitCode ?? null,
    signalCode: null,
    killed: false,
    stdin,
    stdout,
    stderr,
    kill: vi.fn(() => {
      proc.killed = true
      return true
    }),
  })

  const emitJson = (obj: unknown) => {
    stdout.write(JSON.stringify(obj) + "\n")
  }

  const emitRaw = (raw: string) => {
    stdout.write(raw)
  }

  const emitStderr = (raw: string) => {
    stderr.write(raw)
  }

  const closeProcess = (code = 0) => {
    proc.exitCode = code
    proc.emit("exit", code, null)
    proc.emit("close", code)
  }

  return {
    proc: proc as unknown as ChildProcess,
    stdinChunks,
    emitJson,
    emitRaw,
    emitStderr,
    closeProcess,
  }
}

describe("python-bridge environment and helpers", () => {
  it("finds repository root and personal-workspace root correctly", () => {
    const wsRoot = findPersonalWorkspaceRoot()
    expect(fs.existsSync(path.join(wsRoot, "automation"))).toBe(true)
    expect(fs.existsSync(path.join(wsRoot, "app"))).toBe(true)

    const repoRoot = findRepoRoot()
    expect(fs.existsSync(path.join(repoRoot, "personal-workspace"))).toBe(true)
  })

  it("resolves python executable via environment or fallback", () => {
    const origEnv = process.env.MUSE_PYTHON_BIN
    try {
      process.env.MUSE_PYTHON_BIN = process.execPath
      const resolved = resolveMusePython()
      expect(resolved).toBe(path.resolve(process.execPath))
    } finally {
      process.env.MUSE_PYTHON_BIN = origEnv
    }
  })

  it("guards target PID boundaries against system PIDs", () => {
    expect(isSafeTargetPid(undefined)).toBe(false)
    expect(isSafeTargetPid(0)).toBe(false)
    expect(isSafeTargetPid(4)).toBe(false)
    expect(isSafeTargetPid(-1)).toBe(false)
    expect(isSafeTargetPid(process.pid)).toBe(false)
    expect(isSafeTargetPid(12345)).toBe(true)
  })

  it("checks if process is still alive", () => {
    expect(isProcessStillAlive(process.pid)).toBe(false) // current worker PID is protected
    expect(isProcessStillAlive(0)).toBe(false)
    expect(isProcessStillAlive(99999999)).toBe(false)
  })

  it("exports expected queue and line buffer default constants", () => {
    expect(DEFAULT_MAX_PENDING_FRAMES).toBe(64)
    expect(DEFAULT_MAX_LINE_BYTES).toBe(16 * 1024 * 1024)
  })
})

describe("terminateProcessTree and gracefulShutdownChild (Process management & fallback)", () => {
  it("invokes taskkill on Windows with correct arguments", async () => {
    const execFileMock = vi.fn().mockResolvedValue({ stdout: "", stderr: "" })
    const origPlatform = process.platform
    Object.defineProperty(process, "platform", { value: "win32" })

    try {
      const { proc } = createMockProcess({ pid: 54321 })
      await terminateProcessTree(54321, proc, execFileMock as unknown as ExecFileFunction)

      expect(execFileMock).toHaveBeenCalledWith(
        "taskkill",
        ["/PID", "54321", "/T", "/F"],
        expect.objectContaining({ timeout: 3000, windowsHide: true })
      )
      expect(proc.kill).toHaveBeenCalledWith("SIGKILL")
    } finally {
      Object.defineProperty(process, "platform", { value: origPlatform })
    }
  })

  it("shuts down child cleanly when process exits within grace period", async () => {
    const execFileMock = vi.fn().mockResolvedValue({ stdout: "", stderr: "" })
    const { proc, closeProcess } = createMockProcess({ pid: 65432 })

    setTimeout(() => {
      closeProcess(0)
    }, 20)

    await gracefulShutdownChild(proc, 200, undefined, execFileMock as unknown as ExecFileFunction)

    expect(execFileMock).not.toHaveBeenCalled()
  })

  it("forces process tree kill when process does NOT exit after grace period (hang/unresponsive fallback)", async () => {
    const execFileMock = vi.fn().mockResolvedValue({ stdout: "", stderr: "" })
    const origPlatform = process.platform
    Object.defineProperty(process, "platform", { value: "win32" })

    try {
      const { proc } = createMockProcess({ pid: 65432 })
      // Notice: closeProcess is NOT called; child hangs indefinitely

      let settled = false
      const shutdownPromise = gracefulShutdownChild(
        proc,
        50, // short grace period for test
        undefined,
        execFileMock as unknown as ExecFileFunction
      ).then(() => {
        settled = true
      })

      await shutdownPromise

      expect(settled).toBe(true)
      expect(execFileMock).toHaveBeenCalledWith(
        "taskkill",
        ["/PID", "65432", "/T", "/F"],
        expect.anything()
      )
      expect(proc.kill).toHaveBeenCalledWith("SIGKILL")
    } finally {
      Object.defineProperty(process, "platform", { value: origPlatform })
    }
  })
})

describe("pythonMuse.check", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("returns 'ok' when CLI emits status ok and sends default hidden=true", async () => {
    const { proc, stdinChunks, emitJson, closeProcess } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const checkPromise = pythonMuse.check("/tmp/fake-profile", {
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    emitJson({ type: "result", data: { status: "ok" } })
    closeProcess(0)

    const result = await checkPromise
    expect(result).toBe("ok")

    expect(spawnMock).toHaveBeenCalledWith(
      expect.any(String),
      ["-m", "automation.muse.cli"],
      expect.objectContaining({ windowsHide: true })
    )

    const parsedStartup = JSON.parse(stdinChunks[0].trim()) as {
      command: string
      profileDir: string
      hidden: boolean
    }
    expect(parsedStartup).toEqual({
      command: "check",
      profileDir: "/tmp/fake-profile",
      hidden: true,
    })
  })

  it("sends hidden=false when specified in options", async () => {
    const { proc, stdinChunks, emitJson, closeProcess } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const checkPromise = pythonMuse.check("/tmp/fake-profile", {
      hidden: false,
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    emitJson({ type: "result", data: { status: "ok" } })
    closeProcess(0)

    const result = await checkPromise
    expect(result).toBe("ok")

    const parsedStartup = JSON.parse(stdinChunks[0].trim()) as { hidden: boolean }
    expect(parsedStartup.hidden).toBe(false)
  })

  it("returns 'expired' when CLI emits status expired", async () => {
    const { proc, emitJson, closeProcess } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const checkPromise = pythonMuse.check("/tmp/fake-profile", {
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    emitJson({ type: "result", data: { status: "expired" } })
    closeProcess(0)

    const result = await checkPromise
    expect(result).toBe("expired")
  })

  it("returns 'expired' when CLI emits error frame with code SESSION_EXPIRED", async () => {
    const { proc, emitJson, closeProcess } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const checkPromise = pythonMuse.check("/tmp/fake-profile", {
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    emitJson({
      type: "error",
      code: "SESSION_EXPIRED",
      message: "Chat UI did not appear after 60s",
    })
    closeProcess(1)

    const result = await checkPromise
    expect(result).toBe("expired")
  })

  it("throws MuseError when CLI emits error with code other than SESSION_EXPIRED", async () => {
    const { proc, emitJson, closeProcess } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const checkPromise = pythonMuse.check("/tmp/fake-profile", {
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    emitJson({
      type: "error",
      code: "DELIVERY_NOT_CONFIRMED",
      message: "Delivery failed",
    })
    closeProcess(1)

    await expect(checkPromise).rejects.toMatchObject({
      name: "MuseError",
      code: "DELIVERY_NOT_CONFIRMED",
      message: "Delivery failed",
    })
  })

  it("throws MuseError(INTERNAL) and captures stderr when CLI process exits prematurely", async () => {
    const { proc, emitStderr, closeProcess } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const checkPromise = pythonMuse.check("/tmp/fake-profile", {
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    emitStderr("Traceback error occurred in python CLI")
    closeProcess(1)

    await expect(checkPromise).rejects.toMatchObject({
      name: "MuseError",
      code: "INTERNAL",
      message: expect.stringContaining("Traceback error occurred"),
    })
  })

  it("throws MuseError(INTERNAL) when CLI emits invalid JSON frame", async () => {
    const { proc, emitRaw, closeProcess } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const checkPromise = pythonMuse.check("/tmp/fake-profile", {
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    emitRaw("INVALID_JSON_CORRUPTED\n")
    closeProcess(1)

    await expect(checkPromise).rejects.toMatchObject({
      name: "MuseError",
      code: "INTERNAL",
    })
  })

  it("rejects check immediately when stdout buffer exceeds DEFAULT_MAX_LINE_BYTES WITHOUT newline", async () => {
    const { proc, emitRaw } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const checkPromise = pythonMuse.check("/tmp/fake-profile", {
      spawnImpl: spawnMock as unknown as typeof spawn,
      graceMs: 50,
    })

    // Emit huge chunk over 16MB with NO newline character
    const hugeChunk = "A".repeat(DEFAULT_MAX_LINE_BYTES + 64)
    emitRaw(hugeChunk)

    await expect(checkPromise).rejects.toMatchObject({
      name: "MuseError",
      code: "INTERNAL",
      message: "Line exceeded max line bytes",
    })
  })
})

describe("pythonMuse.login", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("starts login and resolves when CLI emits result frame", async () => {
    const { proc, stdinChunks, emitJson, closeProcess } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const loginPromise = pythonMuse.login("/tmp/fake-profile", {
      maxMs: 60_000,
      pollMs: 1_000,
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    expect(JSON.parse(stdinChunks[0].trim())).toEqual({
      command: "login",
      profileDir: "/tmp/fake-profile",
      maxMs: 60_000,
      pollMs: 1_000,
    })

    emitJson({ type: "result", data: {} })
    closeProcess(0)

    await expect(loginPromise).resolves.toBeUndefined()
  })

  it("resolves immediately when user closes Chrome window manually", async () => {
    const { proc, closeProcess } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const loginPromise = pythonMuse.login("/tmp/fake-profile", {
      maxMs: 60_000,
      pollMs: 1_000,
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    closeProcess(0)

    await expect(loginPromise).resolves.toBeUndefined()
  })

  it("cancels cleanly when shouldStop returns true and CLI exits within grace period", async () => {
    const { proc, stdinChunks, closeProcess } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)
    const execFileMock = vi.fn().mockResolvedValue({ stdout: "", stderr: "" })

    let shouldStopCalled = false
    const loginPromise = pythonMuse.login("/tmp/fake-profile", {
      maxMs: 60_000,
      pollMs: 50,
      shouldStop: () => {
        shouldStopCalled = true
        return true
      },
      spawnImpl: spawnMock as unknown as typeof spawn,
      execFileImpl: execFileMock as unknown as ExecFileFunction,
      graceMs: 200,
    })

    await new Promise((r) => setTimeout(r, 60))
    expect(shouldStopCalled).toBe(true)

    const hasCancel = stdinChunks.some((chunk) => chunk.includes('"cancel"'))
    expect(hasCancel).toBe(true)

    closeProcess(0)
    await expect(loginPromise).resolves.toBeUndefined()
    expect(execFileMock).not.toHaveBeenCalled()
  })

  it("kills unresponsive process tree when CLI does NOT exit after cancel grace period", async () => {
    const origPlatform = process.platform
    Object.defineProperty(process, "platform", { value: "win32" })

    try {
      const { proc, stdinChunks } = createMockProcess({ pid: 44444 })
      const spawnMock = vi.fn().mockReturnValue(proc)
      const execFileMock = vi.fn().mockResolvedValue({ stdout: "", stderr: "" })

      const loginPromise = pythonMuse.login("/tmp/fake-profile", {
        maxMs: 60_000,
        pollMs: 20,
        shouldStop: () => true,
        spawnImpl: spawnMock as unknown as typeof spawn,
        execFileImpl: execFileMock as unknown as ExecFileFunction,
        graceMs: 50,
      })

      // Child process hangs and does NOT exit
      await loginPromise

      const hasCancel = stdinChunks.some((chunk) => chunk.includes('"cancel"'))
      expect(hasCancel).toBe(true)

      expect(execFileMock).toHaveBeenCalledWith(
        "taskkill",
        ["/PID", "44444", "/T", "/F"],
        expect.anything()
      )
      expect(proc.kill).toHaveBeenCalledWith("SIGKILL")
    } finally {
      Object.defineProperty(process, "platform", { value: origPlatform })
    }
  })

  it("rejects login when stdout buffer exceeds DEFAULT_MAX_LINE_BYTES WITHOUT newline", async () => {
    const { proc, emitRaw } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const loginPromise = pythonMuse.login("/tmp/fake-profile", {
      maxMs: 60_000,
      spawnImpl: spawnMock as unknown as typeof spawn,
      graceMs: 50,
    })

    const hugeChunk = "B".repeat(DEFAULT_MAX_LINE_BYTES + 64)
    emitRaw(hugeChunk)

    await expect(loginPromise).rejects.toMatchObject({
      name: "MuseError",
      code: "INTERNAL",
      message: "Line exceeded max line bytes",
    })
  })
})

describe("pythonMuse.open & MuseSession", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("opens session and handles newChat command successfully", async () => {
    const { proc, stdinChunks, emitJson } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const session = await pythonMuse.open("/tmp/fake-profile", {
      hidden: true,
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    expect(JSON.parse(stdinChunks[0].trim())).toEqual({
      command: "open",
      profileDir: "/tmp/fake-profile",
      hidden: true,
    })

    const newChatPromise = session.newChat()
    emitJson({ type: "result", data: {} })
    await expect(newChatPromise).resolves.toEqual({ reused: false })

    expect(JSON.parse(stdinChunks[1].trim())).toEqual({ cmd: "new_chat" })
  })

  it("throws MuseError when newChat receives error frame (e.g. SESSION_EXPIRED)", async () => {
    const { proc, emitJson } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const session = await pythonMuse.open("/tmp/fake-profile", {
      hidden: true,
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    const newChatPromise = session.newChat()
    emitJson({
      type: "error",
      code: "SESSION_EXPIRED",
      message: "Chat UI not found",
    })

    await expect(newChatPromise).rejects.toMatchObject({
      name: "MuseError",
      code: "SESSION_EXPIRED",
      message: "Chat UI not found",
    })
  })

  it("handles reload command and returns freshChat boolean", async () => {
    const { proc, stdinChunks, emitJson } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const session = await pythonMuse.open("/tmp/fake-profile", {
      hidden: true,
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    const reloadPromise = session.reload()
    emitJson({ type: "result", data: { fresh_chat: true } })

    const res = await reloadPromise
    expect(res).toEqual({ freshChat: true })
    expect(JSON.parse(stdinChunks[1].trim())).toEqual({ cmd: "reload" })
  })

  it("generates video translating Python snake_case gen_ms to TypeScript camelCase genMs", async () => {
    const { proc, stdinChunks, emitJson } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const session = await pythonMuse.open("/tmp/fake-profile", {
      hidden: true,
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    const logs: string[] = []
    const onLog = (msg: string) => {
      logs.push(msg)
    }

    const genPromise = session.generate({
      prompt: "A dancing cat",
      images: ["/tmp/img1.png"],
      delayMs: [1000, 2000],
      timeoutMs: 30_000,
      chatName: "cat-scene",
      onLog,
    })

    const genCmd = JSON.parse(stdinChunks[1].trim()) as { outPath: string }
    const outPath = genCmd.outPath
    await fs.promises.writeFile(outPath, Buffer.from("fake-mp4-data"))
    expect(fs.existsSync(outPath)).toBe(true)

    emitJson({ type: "log", msg: "Muse đang xử lý..." })

    // Frame emitted by Python CLI has `gen_ms` in snake_case
    emitJson({
      type: "result",
      data: {
        kind: "video",
        width: 1280,
        height: 720,
        gen_ms: 7850,
      },
    })

    const res = await genPromise
    expect(logs).toEqual(["Muse đang xử lý..."])

    if (res.kind === "video") {
      expect(res.bytes.toString()).toBe("fake-mp4-data")
      expect(res.width).toBe(1280)
      expect(res.height).toBe(720)
      expect(res.genMs).toBe(7850) // verified translated to genMs
    } else {
      expect.fail("Expected video result")
    }

    expect(fs.existsSync(outPath)).toBe(false)
  })

  it("processes async onLog strictly sequentially and ensures generate does not resolve before onLog completes", async () => {
    const { proc, stdinChunks, emitJson } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const session = await pythonMuse.open("/tmp/fake-profile", {
      hidden: true,
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    const events: string[] = []
    let activeLogs = 0
    let maxConcurrentLogs = 0

    let releaseLog1!: () => void
    const log1Gate = new Promise<void>((resolve) => {
      releaseLog1 = resolve
    })

    let releaseLog2!: () => void
    const log2Gate = new Promise<void>((resolve) => {
      releaseLog2 = resolve
    })

    const onLog = async (msg: string) => {
      activeLogs++
      maxConcurrentLogs = Math.max(maxConcurrentLogs, activeLogs)
      events.push(`start:${msg}`)

      if (msg === "log-1") {
        await log1Gate
      } else if (msg === "log-2") {
        await log2Gate
      }

      events.push(`end:${msg}`)
      activeLogs--
    }

    let generateSettled = false
    const genPromise = session
      .generate({
        prompt: "A sequential cat",
        images: [],
        delayMs: [1000, 2000],
        timeoutMs: 30_000,
        onLog,
      })
      .then((res) => {
        generateSettled = true
        events.push("generate:resolved")
        return res
      })

    const genCmd = JSON.parse(stdinChunks[1].trim()) as { outPath: string }
    const outPath = genCmd.outPath
    await fs.promises.writeFile(outPath, Buffer.from("fake-mp4-data"))

    // 1. Emit log-1
    emitJson({ type: "log", msg: "log-1" })

    // Allow microtasks to execute so log-1 starts
    await new Promise((r) => setTimeout(r, 25))

    expect(events).toEqual(["start:log-1"])
    expect(activeLogs).toBe(1)
    expect(generateSettled).toBe(false)

    // 2. While log-1 is still blocked on log1Gate, emit log-2 and result IMMEDIATELY
    emitJson({ type: "log", msg: "log-2" })
    emitJson({
      type: "result",
      data: {
        kind: "video",
        width: 1280,
        height: 720,
        gen_ms: 1234,
      },
    })

    // Wait a bit to ensure stdout chunks are read by the bridge
    await new Promise((r) => setTimeout(r, 30))

    // Assert: log-1 is STILL the only active log; log-2 has NOT started; generate has NOT settled!
    expect(events).toEqual(["start:log-1"])
    expect(activeLogs).toBe(1)
    expect(generateSettled).toBe(false)

    // 3. Release log-1
    releaseLog1()

    // Wait for microtasks
    await new Promise((r) => setTimeout(r, 25))

    // Assert: log-1 has ended, log-2 has started, but generate has STILL not settled!
    expect(events).toEqual(["start:log-1", "end:log-1", "start:log-2"])
    expect(activeLogs).toBe(1)
    expect(generateSettled).toBe(false)

    // 4. Release log-2
    releaseLog2()

    const res = await genPromise

    // Assert: log-2 has ended, and ONLY THEN generate resolved
    expect(events).toEqual([
      "start:log-1",
      "end:log-1",
      "start:log-2",
      "end:log-2",
      "generate:resolved",
    ])
    expect(activeLogs).toBe(0)
    expect(maxConcurrentLogs).toBe(1) // No overlapping!
    expect(generateSettled).toBe(true)
    expect(res.kind).toBe("video")
    expect(fs.existsSync(outPath)).toBe(false)
  })

  it("does not fail generate or hang close if onLog callback throws an error", async () => {
    const { proc, stdinChunks, emitJson } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const session = await pythonMuse.open("/tmp/fake-profile", {
      hidden: true,
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    const onLog = vi.fn().mockRejectedValue(new Error("logger exploded"))

    const genPromise = session.generate({
      prompt: "Failing log handler",
      images: [],
      delayMs: [1000, 2000],
      timeoutMs: 30_000,
      onLog,
    })

    const genCmd = JSON.parse(stdinChunks[1].trim()) as { outPath: string }
    const outPath = genCmd.outPath
    await fs.promises.writeFile(outPath, Buffer.from("fake-mp4-data"))

    emitJson({ type: "log", msg: "erroneous-log" })
    emitJson({
      type: "result",
      data: { kind: "video", width: 100, height: 100, gen_ms: 500 },
    })

    const res = await genPromise
    expect(res.kind).toBe("video")
    expect(onLog).toHaveBeenCalledWith("erroneous-log")
    expect(fs.existsSync(outPath)).toBe(false)
  })

  it("rejects command, cleans up temp files and closes process when pending frame queue limit is exceeded", async () => {
    const { proc, stdinChunks, emitJson } = createMockProcess({ pid: 66666 })
    const spawnMock = vi.fn().mockReturnValue(proc)
    const execFileMock = vi.fn().mockResolvedValue({ stdout: "", stderr: "" })

    const session = await pythonMuse.open("/tmp/fake-profile", {
      hidden: true,
      maxPendingFrames: 5,
      spawnImpl: spawnMock as unknown as typeof spawn,
      execFileImpl: execFileMock as unknown as ExecFileFunction,
      graceMs: 50,
    })

    // Keep onLog pending forever to back up the queue
    let started = false
    const onLog = vi.fn().mockImplementation(() => {
      started = true
      return new Promise<void>(() => {}) // intentionally held pending
    })

    const genPromise = session.generate({
      prompt: "Queue limit overflow test",
      images: [],
      delayMs: [1000, 2000],
      timeoutMs: 30_000,
      onLog,
    })

    const genCmd = JSON.parse(stdinChunks[1].trim()) as { outPath: string }
    const outPath = genCmd.outPath
    await fs.promises.writeFile(outPath, Buffer.from("fake-mp4-data"))
    expect(fs.existsSync(outPath)).toBe(true)

    // Emit initial log to start onLog and hold it
    emitJson({ type: "log", msg: "initial-log" })
    await new Promise((r) => setTimeout(r, 20))
    expect(started).toBe(true)

    // Flood 6 more frames to exceed maxPendingFrames (5)
    for (let i = 1; i <= 6; i++) {
      emitJson({ type: "log", msg: `queued-log-${i}` })
    }

    // In-flight generate must reject with controlled MuseError indicating queue limit
    await expect(genPromise).rejects.toMatchObject({
      name: "MuseError",
      code: "INTERNAL",
      message: expect.stringMatching(/Pending frame queue limit exceeded/i),
    })

    // Temp file must be cleaned up
    expect(fs.existsSync(outPath)).toBe(false)
  })

  it("rejects command when session stdout buffer exceeds limit WITHOUT newline", async () => {
    const { proc, emitRaw } = createMockProcess()
    const spawnMock = vi.fn().mockReturnValue(proc)

    const session = await pythonMuse.open("/tmp/fake-profile", {
      hidden: true,
      spawnImpl: spawnMock as unknown as typeof spawn,
    })

    const newChatPromise = session.newChat()

    // Emit a chunk slightly over 16MB limit with NO newline
    const hugeChunk = "C".repeat(DEFAULT_MAX_LINE_BYTES + 10)
    emitRaw(hugeChunk)

    await expect(newChatPromise).rejects.toMatchObject({
      name: "MuseError",
      code: "INTERNAL",
      message: "Line exceeded max line bytes",
    })
  })

  it("closes session cleanly when process exits within grace period", async () => {
    const { proc, stdinChunks, closeProcess } = createMockProcess({ pid: 77777 })
    const spawnMock = vi.fn().mockReturnValue(proc)
    const execFileMock = vi.fn().mockResolvedValue({ stdout: "", stderr: "" })

    const session = await pythonMuse.open("/tmp/fake-profile", {
      hidden: true,
      spawnImpl: spawnMock as unknown as typeof spawn,
      execFileImpl: execFileMock as unknown as ExecFileFunction,
      graceMs: 300,
    })

    const closePromise = session.close()
    const closeCmd = stdinChunks.find((c) => c.includes('"close"'))
    expect(closeCmd).toBeTruthy()

    closeProcess(0)
    await expect(closePromise).resolves.toBeUndefined()
    expect(execFileMock).not.toHaveBeenCalled()
  })

  it("settles in-flight generate and queued commands and cleans up temp files when closed cleanly", async () => {
    const { proc, stdinChunks, closeProcess } = createMockProcess({ pid: 77778 })
    const spawnMock = vi.fn().mockReturnValue(proc)

    const session = await pythonMuse.open("/tmp/fake-profile", {
      hidden: true,
      spawnImpl: spawnMock as unknown as typeof spawn,
      graceMs: 200,
    })

    // Start a generate call that is blocked waiting for CLI response
    const genPromise = session
      .generate({
        prompt: "Pending generation",
        images: [],
        delayMs: [1000, 2000],
        timeoutMs: 30_000,
      })
      .catch((err: unknown) => err)

    const genCmd = JSON.parse(stdinChunks[1].trim()) as { outPath: string }
    const outPath = genCmd.outPath
    await fs.promises.writeFile(outPath, Buffer.from("temp-video-in-flight"))
    expect(fs.existsSync(outPath)).toBe(true)

    // Also queue a second command while generate is still in-flight
    const queuedNewChatPromise = session.newChat().catch((err: unknown) => err)

    // Trigger close before CLI responds
    const closePromise = session.close()
    closeProcess(0)

    await expect(closePromise).resolves.toBeUndefined()

    // Both in-flight and queued promises must reject controlled without hanging
    const genErr = await genPromise
    expect(genErr).toMatchObject({
      name: "MuseError",
      code: "INTERNAL",
      message: expect.stringMatching(/Session closed/i),
    })

    const queuedErr = await queuedNewChatPromise
    expect(queuedErr).toMatchObject({
      name: "MuseError",
      code: "INTERNAL",
      message: expect.stringMatching(/Session closed/i),
    })

    // Temp file must be cleaned up
    expect(fs.existsSync(outPath)).toBe(false)
  })

  it("escalates to process tree kill when CLI hangs on close and settles in-flight commands (fallback kill)", async () => {
    const origPlatform = process.platform
    Object.defineProperty(process, "platform", { value: "win32" })

    try {
      const { proc, stdinChunks } = createMockProcess({ pid: 88888 })
      const spawnMock = vi.fn().mockReturnValue(proc)
      const execFileMock = vi.fn().mockResolvedValue({ stdout: "", stderr: "" })

      const session = await pythonMuse.open("/tmp/fake-profile", {
        hidden: true,
        spawnImpl: spawnMock as unknown as typeof spawn,
        execFileImpl: execFileMock as unknown as ExecFileFunction,
        graceMs: 50,
      })

      // Start an in-flight generate call
      const genPromise = session
        .generate({
          prompt: "Blocked generate on hang CLI",
          images: [],
          delayMs: [1000, 2000],
          timeoutMs: 30_000,
        })
        .catch((err: unknown) => err)

      const genCmd = JSON.parse(stdinChunks[1].trim()) as { outPath: string }
      const outPath = genCmd.outPath
      await fs.promises.writeFile(outPath, Buffer.from("temp-video-hang"))
      expect(fs.existsSync(outPath)).toBe(true)

      // Child hangs indefinitely and does not exit
      const closePromise = session.close()

      await closePromise

      const closeCmd = stdinChunks.find((c) => c.includes('"close"'))
      expect(closeCmd).toBeTruthy()

      expect(execFileMock).toHaveBeenCalledWith(
        "taskkill",
        ["/PID", "88888", "/T", "/F"],
        expect.anything()
      )
      expect(proc.kill).toHaveBeenCalledWith("SIGKILL")

      // In-flight command must reject with controlled error, not hang
      const genErr = await genPromise
      expect(genErr).toMatchObject({
        name: "MuseError",
        code: "INTERNAL",
        message: expect.stringMatching(/Session closed/i),
      })

      // Temp file must be cleaned up
      expect(fs.existsSync(outPath)).toBe(false)
    } finally {
      Object.defineProperty(process, "platform", { value: origPlatform })
    }
  })
})

describe("Real Python Subprocess Integration (Isolated environment, NO browser, NO network)", () => {
  it("spawns real python subprocess via bridge and proves automation package & JSON-lines IPC work without network/browser", async () => {
    // Tests real python invocation against automation.muse.cli with an empty profileDir string.
    // In cli.py:
    //   profile_dir = config.get("profileDir")
    //   if not profile_dir or not isinstance(profile_dir, str):
    //       _emit_error("INTERNAL", "profileDir is required and must be a string")
    //       return 1
    // Proves:
    // 1. Python binary executes for real (resolveMusePython)
    // 2. automation module is found on PYTHONPATH (NO 'No module named automation')
    // 3. stdin/stdout JSON-lines communication works live between Node and Python
    // 4. GUARANTEE: Does NOT call check_session(), does NOT launch Chrome/browser,
    //    does NOT make any network/HTTP request, does NOT access https://muse.ai/.
    const pythonBin = resolveMusePython()
    if (!fs.existsSync(pythonBin) && !pythonBin.startsWith("python")) {
      throw new Error(`Python binary not found at ${pythonBin}`)
    }

    await expect(pythonMuse.check("", { hidden: true })).rejects.toMatchObject({
      name: "MuseError",
      code: "INTERNAL",
      message: expect.stringContaining("profileDir is required"),
    })
  }, 15_000)

  it("verifies real python environment can import automation.muse.cli package directly without error", async () => {
    const pythonBin = resolveMusePython()
    const wsRoot = findPersonalWorkspaceRoot()
    const repoRoot = findRepoRoot()
    const { execFile } = await import("node:child_process")
    const { promisify } = await import("node:util")
    const execFileAsync = promisify(execFile)

    const env = {
      ...process.env,
      PYTHONPATH: [wsRoot, repoRoot].join(path.delimiter),
      PYTHONSAFEPATH: "1",
      PYTHONUNBUFFERED: "1",
    }

    const { stdout, stderr } = await execFileAsync(
      pythonBin,
      ["-c", "import automation.muse.cli; print('AUTOMATION_PACKAGE_OK')"],
      {
        cwd: wsRoot,
        env,
        timeout: 10_000,
        windowsHide: true,
      }
    )

    expect(stderr.toString()).toBe("")
    expect(stdout.toString().trim()).toBe("AUTOMATION_PACKAGE_OK")
  }, 15_000)
})
