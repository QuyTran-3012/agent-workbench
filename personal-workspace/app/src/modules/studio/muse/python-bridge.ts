import { execFile, spawn, type ChildProcess } from "node:child_process"
import { randomUUID } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { StringDecoder } from "node:string_decoder"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import {
  type GenerateResult,
  type MuseBrowser,
  MuseError,
  type MuseErrorCode,
  type MuseSession,
} from "./types"

const execFileAsync = promisify(execFile)

export const DEFAULT_MAX_LINE_BYTES = 16 * 1024 * 1024 // 16 MB
export const DEFAULT_MAX_PENDING_FRAMES = 64
export const DEFAULT_GRACE_MS = 3_000
export const TASKKILL_TIMEOUT_MS = 3_000

export type ExecFileFunction = (
  file: string,
  args: readonly string[],
  options?: {
    timeout?: number
    windowsHide?: boolean
    env?: NodeJS.ProcessEnv
    cwd?: string
  }
) => Promise<{ stdout: string | Buffer; stderr: string | Buffer }>

export type PythonBridgeOptions = {
  spawnImpl?: typeof spawn
  pythonBin?: string
  repoRoot?: string
  personalWorkspaceRoot?: string
  graceMs?: number
  maxPendingFrames?: number
  execFileImpl?: ExecFileFunction
}

type CliFrame =
  | { type: "result"; data?: unknown }
  | { type: "log"; msg?: string }
  | { type: "error"; code: string; message?: string }

function parseCliFrame(rawJson: string): CliFrame {
  const parsed = JSON.parse(rawJson) as unknown
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("CLI output frame must be an object")
  }
  const frameObj = parsed as Record<string, unknown>
  if (typeof frameObj.type !== "string") {
    throw new Error("CLI output frame missing type field")
  }
  return frameObj as unknown as CliFrame
}

/**
 * Finds the `personal-workspace` directory containing `automation/` and `app/`.
 */
export function findPersonalWorkspaceRoot(
  startDir = path.dirname(fileURLToPath(import.meta.url))
): string {
  let curr = path.resolve(startDir)
  while (true) {
    if (
      fs.existsSync(path.join(curr, "automation")) &&
      fs.existsSync(path.join(curr, "app"))
    ) {
      return curr
    }
    const parent = path.dirname(curr)
    if (parent === curr) break
    curr = parent
  }
  return path.resolve(startDir, "../../../../..")
}

/**
 * Finds the repository root containing `personal-workspace`.
 */
export function findRepoRoot(
  startDir = path.dirname(fileURLToPath(import.meta.url))
): string {
  let curr = path.resolve(startDir)
  while (true) {
    if (
      fs.existsSync(path.join(curr, "personal-workspace")) &&
      fs.existsSync(path.join(curr, "personal-workspace", "automation"))
    ) {
      return curr
    }
    const parent = path.dirname(curr)
    if (parent === curr) break
    curr = parent
  }
  return path.resolve(startDir, "../../../../../..")
}

/**
 * Builds subprocess environment ensuring personal-workspace is on PYTHONPATH
 * so `python -m automation.muse.cli` can be imported reliably regardless of cwd.
 */
export function buildSubprocessEnv(
  personalWorkspaceRoot: string,
  repoRoot: string
): NodeJS.ProcessEnv {
  const delimiter = process.platform === "win32" ? ";" : ":"
  const pyPathParts = [personalWorkspaceRoot, repoRoot]
  if (process.env.PYTHONPATH) {
    pyPathParts.push(process.env.PYTHONPATH)
  }
  return {
    ...process.env,
    PYTHONPATH: pyPathParts.join(delimiter),
    PYTHONSAFEPATH: "1",
    PYTHONUNBUFFERED: "1",
    PYTHONIOENCODING: "utf-8",
  }
}

/**
 * Resolves the python executable for running the Muse CLI.
 */
export function resolveMusePython(
  personalWorkspaceRoot = findPersonalWorkspaceRoot(),
  repoRoot = findRepoRoot()
): string {
  if (process.env.MUSE_PYTHON_BIN && fs.existsSync(process.env.MUSE_PYTHON_BIN)) {
    return path.resolve(process.env.MUSE_PYTHON_BIN)
  }
  if (process.env.PYTHON_BIN && fs.existsSync(process.env.PYTHON_BIN)) {
    return path.resolve(process.env.PYTHON_BIN)
  }

  const isWindows = process.platform === "win32"
  const binName = isWindows ? "Scripts/python.exe" : "bin/python"

  const candidates = [
    path.resolve(personalWorkspaceRoot, "crawlers/.venv", binName),
    path.resolve(personalWorkspaceRoot, ".venv", binName),
    path.resolve(repoRoot, ".venv", binName),
  ]

  for (const cand of candidates) {
    if (fs.existsSync(cand)) {
      return cand
    }
  }

  return isWindows ? "python.exe" : "python3"
}

export function isSafeTargetPid(pid: number | undefined): pid is number {
  return (
    typeof pid === "number" &&
    Number.isInteger(pid) &&
    pid > 4 &&
    pid !== process.pid
  )
}

export function isProcessStillAlive(pid: number): boolean {
  if (!isSafeTargetPid(pid)) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err: unknown) {
    const nodeErr = err as NodeJS.ErrnoException | null
    return nodeErr?.code === "EPERM"
  }
}

/**
 * Forcefully terminates a process and its child tree.
 * On Windows, invokes `taskkill /PID <pid> /T /F`.
 * On POSIX, sends `SIGKILL` to process group or PID.
 */
export async function terminateProcessTree(
  pid: number | undefined,
  proc?: ChildProcess | null,
  execFileImpl: ExecFileFunction = execFileAsync
): Promise<void> {
  if (!isSafeTargetPid(pid) && !proc) return

  if (process.platform === "win32") {
    if (isSafeTargetPid(pid)) {
      try {
        await execFileImpl("taskkill", ["/PID", String(pid), "/T", "/F"], {
          timeout: TASKKILL_TIMEOUT_MS,
          windowsHide: true,
        })
      } catch {
        // Ignore if process already exited or PID not found
      }
    }
    if (proc && !proc.killed) {
      try {
        proc.kill("SIGKILL")
      } catch {
        // ignore
      }
    }
  } else {
    if (isSafeTargetPid(pid)) {
      try {
        process.kill(-pid, "SIGKILL")
      } catch {
        try {
          process.kill(pid, "SIGKILL")
        } catch {
          // ignore
        }
      }
    }
    if (proc && !proc.killed) {
      try {
        proc.kill("SIGKILL")
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Shuts down a child process gracefully within graceMs.
 * If the process does not terminate within the grace period, forcefully kills its process tree.
 */
export async function gracefulShutdownChild(
  proc: ChildProcess,
  graceMs = DEFAULT_GRACE_MS,
  onBeforeGrace?: () => void,
  execFileImpl: ExecFileFunction = execFileAsync
): Promise<void> {
  try {
    onBeforeGrace?.()
  } catch {
    // ignore
  }

  if (proc.exitCode !== null || proc.signalCode !== null) {
    return
  }

  const pid = proc.pid
  let exited = false

  await new Promise<void>((resolve) => {
    let timer: NodeJS.Timeout | null = null

    const onExit = () => {
      exited = true
      if (timer) clearTimeout(timer)
      proc.removeListener("exit", onExit)
      proc.removeListener("close", onExit)
      resolve()
    }

    proc.once("exit", onExit)
    proc.once("close", onExit)

    timer = setTimeout(() => {
      proc.removeListener("exit", onExit)
      proc.removeListener("close", onExit)
      resolve()
    }, graceMs)
  })

  if (!exited) {
    await terminateProcessTree(pid, proc, execFileImpl)
  }
}

type CommandQueueItem = {
  payload: Record<string, unknown>
  resolve: (value: unknown) => void
  reject: (err: unknown) => void
  onLog?: (msg: string) => Promise<void> | void
  outPath?: string
}

export class PythonMuseSession implements MuseSession {
  private proc: ChildProcess
  private graceMs: number
  private execFileImpl: ExecFileFunction
  private maxPendingFrames: number
  private decoder = new StringDecoder("utf8")
  private buffer = ""
  private stderrBuffer = ""
  private currentCommand: CommandQueueItem | null = null
  private commandQueue: CommandQueueItem[] = []
  private isProcessingQueue = false
  private frameQueue: CliFrame[] = []
  private isProcessingFrames = false
  private closed = false
  private fatalError: MuseError | null = null

  constructor(
    proc: ChildProcess,
    graceMs = DEFAULT_GRACE_MS,
    execFileImpl: ExecFileFunction = execFileAsync,
    maxPendingFrames = DEFAULT_MAX_PENDING_FRAMES
  ) {
    this.proc = proc
    this.graceMs = graceMs
    this.execFileImpl = execFileImpl
    this.maxPendingFrames = maxPendingFrames
    this.setupListeners()
  }

  public initStartup(startupPayload: Record<string, unknown>): void {
    if (this.proc.stdin && this.proc.stdin.writable) {
      this.proc.stdin.write(JSON.stringify(startupPayload) + "\n", "utf8")
    }
  }

  private setupListeners(): void {
    // Drain stderr continuously to prevent OS pipe buffer deadlocks
    this.proc.stderr?.on("data", (chunk: Buffer) => {
      this.stderrBuffer += chunk.toString("utf8")
      if (this.stderrBuffer.length > 64 * 1024) {
        this.stderrBuffer = this.stderrBuffer.slice(-64 * 1024)
      }
    })

    this.proc.stdout?.on("data", (chunk: Buffer) => {
      if (this.closed || this.fatalError) return

      this.buffer += this.decoder.write(chunk)

      // Guard buffer size BEFORE newline processing to prevent unbuffered memory bloat
      if (Buffer.byteLength(this.buffer, "utf8") > DEFAULT_MAX_LINE_BYTES) {
        const err = new MuseError(
          "INTERNAL" as MuseErrorCode,
          "Line exceeded max line bytes"
        )
        this.handleFatalError(err)
        this.close().catch(() => {})
        return
      }

      let idx: number
      while ((idx = this.buffer.indexOf("\n")) !== -1) {
        if (this.closed || this.fatalError) return

        const line = this.buffer.slice(0, idx).trim()
        this.buffer = this.buffer.slice(idx + 1)
        if (!line) continue

        let frame: CliFrame
        try {
          frame = parseCliFrame(line)
        } catch (parseErr: unknown) {
          const msg = parseErr instanceof Error ? parseErr.message : String(parseErr)
          const err = new MuseError(
            "INTERNAL" as MuseErrorCode,
            `Invalid JSON frame from CLI: ${msg}`
          )
          this.handleFatalError(err)
          this.close().catch(() => {})
          return
        }

        this.enqueueFrame(frame)
        if (this.closed || this.fatalError) return
      }
    })

    this.proc.on("error", (err: Error) => {
      this.handleFatalError(
        new MuseError("INTERNAL" as MuseErrorCode, err.message)
      )
    })

    this.proc.on("close", async (code: number | null) => {
      // If frames are queued or being processed, wait briefly for them to drain
      // so any final result/log frames emitted right before close are processed.
      if (
        !this.closed &&
        !this.fatalError &&
        (this.isProcessingFrames || this.frameQueue.length > 0)
      ) {
        const deadline = Date.now() + 1000
        while (
          (this.isProcessingFrames || this.frameQueue.length > 0) &&
          Date.now() < deadline
        ) {
          if (this.closed || this.fatalError) break
          await new Promise((r) => setTimeout(r, 5))
        }
      }

      const stderrSnippet = this.stderrBuffer.trim()
        ? `: ${this.stderrBuffer.trim().slice(-200)}`
        : ""
      const err = new MuseError(
        "INTERNAL" as MuseErrorCode,
        this.closed
          ? `Session closed (process exited with code ${code})`
          : `CLI process exited unexpectedly with code ${code}${stderrSnippet}`
      )
      this.handleFatalError(err)
    })
  }

  private enqueueFrame(frame: CliFrame): void {
    if (this.closed || this.fatalError) {
      return
    }

    if (this.frameQueue.length >= this.maxPendingFrames) {
      const err = new MuseError(
        "INTERNAL" as MuseErrorCode,
        `Pending frame queue limit exceeded (${this.maxPendingFrames} frames)`
      )
      this.handleFatalError(err)
      this.close().catch(() => {})
      return
    }

    this.frameQueue.push(frame)
    this.processFrameQueue().catch(() => {})
  }

  private async processFrameQueue(): Promise<void> {
    if (this.isProcessingFrames) {
      return
    }
    this.isProcessingFrames = true

    try {
      while (this.frameQueue.length > 0) {
        if (this.closed || this.fatalError) {
          this.frameQueue = []
          break
        }
        const frame = this.frameQueue.shift()!
        try {
          await this.handleFrame(frame)
        } catch {
          // Guard against unexpected errors during frame handling
        }
      }
    } finally {
      this.isProcessingFrames = false
      if (this.frameQueue.length > 0 && !this.closed && !this.fatalError) {
        this.processFrameQueue().catch(() => {})
      }
    }
  }

  private async handleFrame(frame: CliFrame): Promise<void> {
    if (frame.type === "log") {
      if (this.currentCommand?.onLog) {
        try {
          await this.currentCommand.onLog(String(frame.msg ?? ""))
        } catch {
          // Do not fail command if log handler throws
        }
      }
      return
    }

    if (frame.type === "result") {
      if (this.currentCommand) {
        const cmd = this.currentCommand
        this.currentCommand = null
        cmd.resolve(frame.data)
        this.processNextInQueue()
      }
      return
    }

    if (frame.type === "error") {
      const museErr = new MuseError(
        frame.code as MuseErrorCode,
        frame.message ?? frame.code
      )
      if (this.currentCommand) {
        const cmd = this.currentCommand
        this.currentCommand = null
        cmd.reject(museErr)
        this.processNextInQueue()
      } else {
        this.fatalError = museErr
      }
      return
    }
  }

  private rejectAllPendingCommands(err: MuseError): void {
    this.frameQueue = []
    if (this.currentCommand) {
      const cmd = this.currentCommand
      this.currentCommand = null
      if (cmd.outPath) {
        fs.promises.unlink(cmd.outPath).catch(() => {})
      }
      cmd.reject(err)
    }

    while (this.commandQueue.length > 0) {
      const next = this.commandQueue.shift()!
      if (next.outPath) {
        fs.promises.unlink(next.outPath).catch(() => {})
      }
      next.reject(err)
    }
  }

  private handleFatalError(err: MuseError): void {
    this.fatalError = err
    this.proc.stdout?.pause?.()
    this.rejectAllPendingCommands(err)
  }

  private sendCommand<T>(
    payload: Record<string, unknown>,
    options?: {
      onLog?: (msg: string) => Promise<void> | void
      outPath?: string
    }
  ): Promise<T> {
    if (this.closed) {
      return Promise.reject(
        new MuseError("INTERNAL" as MuseErrorCode, "Session is already closed")
      )
    }
    if (this.fatalError) {
      return Promise.reject(this.fatalError)
    }

    return new Promise<T>((resolve, reject) => {
      this.commandQueue.push({
        payload,
        resolve: resolve as (value: unknown) => void,
        reject,
        onLog: options?.onLog,
        outPath: options?.outPath,
      })
      this.processNextInQueue()
    })
  }

  private processNextInQueue(): void {
    if (this.isProcessingQueue || this.currentCommand !== null) {
      return
    }
    if (this.commandQueue.length === 0) {
      return
    }

    this.isProcessingQueue = true
    const item = this.commandQueue.shift()!
    this.currentCommand = item

    try {
      if (!this.proc.stdin || !this.proc.stdin.writable) {
        throw new MuseError(
          "INTERNAL" as MuseErrorCode,
          "CLI process stdin is not writable"
        )
      }
      this.proc.stdin.write(JSON.stringify(item.payload) + "\n", "utf8")
    } catch (err: unknown) {
      this.currentCommand = null
      const errorToReject =
        err instanceof MuseError
          ? err
          : new MuseError(
              "INTERNAL" as MuseErrorCode,
              err instanceof Error ? err.message : String(err)
            )
      item.reject(errorToReject)
    } finally {
      this.isProcessingQueue = false
    }
  }

  async newChat(opts?: {
    deleteName?: string
    reuseName?: string
  }): Promise<{ reused: boolean }> {
    const data = await this.sendCommand<{ reused?: boolean }>({
      cmd: "new_chat",
      ...(opts?.deleteName ? { deleteName: opts.deleteName } : {}),
      ...(opts?.reuseName ? { reuseName: opts.reuseName } : {}),
    })
    return { reused: Boolean(data?.reused) }
  }

  async reload(): Promise<{ freshChat: boolean }> {
    const data = await this.sendCommand<{ fresh_chat?: boolean }>({
      cmd: "reload",
    })
    return { freshChat: Boolean(data?.fresh_chat) }
  }

  async generate(input: {
    prompt: string
    images: string[]
    delayMs: [number, number]
    timeoutMs: number
    chatName?: string
    onLog?: (msg: string) => Promise<void> | void
  }): Promise<GenerateResult> {
    const tmpOut = path.join(os.tmpdir(), `muse-${randomUUID()}.mp4`)

    try {
      const data = await this.sendCommand<{
        kind?: string
        width?: number
        height?: number
        gen_ms?: number
        genMs?: number
      }>(
        {
          cmd: "generate",
          prompt: input.prompt,
          images: input.images,
          delayMs: input.delayMs,
          timeoutMs: input.timeoutMs,
          chatName: input.chatName,
          outPath: tmpOut,
        },
        {
          onLog: input.onLog,
          outPath: tmpOut,
        }
      )

      if (data?.kind === "video") {
        let bytes: Buffer
        try {
          bytes = await fs.promises.readFile(tmpOut)
        } catch (readErr: unknown) {
          const msg =
            readErr instanceof Error ? readErr.message : String(readErr)
          throw new MuseError(
            "INTERNAL" as MuseErrorCode,
            `Failed to read generated video at ${tmpOut}: ${msg}`
          )
        } finally {
          await fs.promises.unlink(tmpOut).catch(() => {})
        }

        // Bridge translates Python snake_case `gen_ms` to TypeScript camelCase `genMs`
        const rawGenMs = data.gen_ms ?? data.genMs ?? 0

        return {
          kind: "video",
          bytes,
          width: Number(data.width ?? 0),
          height: Number(data.height ?? 0),
          genMs: Number(rawGenMs),
        }
      }

      await fs.promises.unlink(tmpOut).catch(() => {})
      return { kind: "no_video" }
    } catch (err: unknown) {
      await fs.promises.unlink(tmpOut).catch(() => {})
      throw err
    }
  }

  async close(): Promise<void> {
    if (this.closed) return
    this.closed = true

    const doCloseCmd = () => {
      if (this.proc.stdin && this.proc.stdin.writable) {
        try {
          this.proc.stdin.write(JSON.stringify({ cmd: "close" }) + "\n")
        } catch {
          // ignore
        }
      }
    }

    try {
      await gracefulShutdownChild(
        this.proc,
        this.graceMs,
        doCloseCmd,
        this.execFileImpl
      )
    } finally {
      // Đảm bảo tất cả lệnh đang chờ / đang xếp hàng đều được reject dứt điểm, không để promise treo
      const closeErr = new MuseError(
        "INTERNAL" as MuseErrorCode,
        "Session closed"
      )
      this.rejectAllPendingCommands(closeErr)
    }
  }
}

export type ExtendedMuseBrowser = MuseBrowser & {
  open(
    profileDir: string,
    opts: { hidden: boolean } & PythonBridgeOptions
  ): Promise<MuseSession>
  login(
    profileDir: string,
    opts: {
      maxMs: number
      pollMs?: number
      shouldStop?: () => Promise<boolean> | boolean
    } & PythonBridgeOptions
  ): Promise<void>
  check(
    profileDir: string,
    opts?: { hidden?: boolean } & PythonBridgeOptions
  ): Promise<"ok" | "expired">
}

export const pythonMuse: ExtendedMuseBrowser = {
  async open(
    profileDir: string,
    opts: { hidden: boolean } & PythonBridgeOptions
  ): Promise<MuseSession> {
    const personalWorkspaceRoot =
      opts?.personalWorkspaceRoot ?? findPersonalWorkspaceRoot()
    const repoRoot = opts?.repoRoot ?? findRepoRoot()
    const pythonBin =
      opts?.pythonBin ?? resolveMusePython(personalWorkspaceRoot, repoRoot)
    const spawnFn = opts?.spawnImpl ?? spawn
    const graceMs = opts?.graceMs ?? DEFAULT_GRACE_MS
    const maxPendingFrames =
      opts?.maxPendingFrames ?? DEFAULT_MAX_PENDING_FRAMES
    const execFileImpl = opts?.execFileImpl ?? execFileAsync

    const proc = spawnFn(pythonBin, ["-m", "automation.muse.cli"], {
      cwd: personalWorkspaceRoot,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      env: buildSubprocessEnv(personalWorkspaceRoot, repoRoot),
    })

    const session = new PythonMuseSession(
      proc,
      graceMs,
      execFileImpl,
      maxPendingFrames
    )

    session.initStartup({
      command: "open",
      profileDir,
      hidden: opts.hidden,
    })

    await new Promise<void>((resolve, reject) => {
      let settled = false
      const onSpawn = () => {
        if (settled) return
        settled = true
        proc.removeListener("error", onError)
        resolve()
      }
      const onError = (err: Error) => {
        if (settled) return
        settled = true
        proc.removeListener("spawn", onSpawn)
        reject(
          new MuseError(
            "INTERNAL" as MuseErrorCode,
            `Failed to spawn Muse CLI: ${err.message}`
          )
        )
      }

      if (proc.pid !== undefined && proc.pid > 0) {
        resolve()
      } else {
        proc.once("spawn", onSpawn)
        proc.once("error", onError)
      }
    })

    return session
  },

  async login(
    profileDir: string,
    opts: {
      maxMs: number
      pollMs?: number
      shouldStop?: () => Promise<boolean> | boolean
    } & PythonBridgeOptions
  ): Promise<void> {
    const personalWorkspaceRoot =
      opts.personalWorkspaceRoot ?? findPersonalWorkspaceRoot()
    const repoRoot = opts.repoRoot ?? findRepoRoot()
    const pythonBin =
      opts.pythonBin ?? resolveMusePython(personalWorkspaceRoot, repoRoot)
    const spawnFn = opts.spawnImpl ?? spawn
    const graceMs = opts.graceMs ?? DEFAULT_GRACE_MS
    const execFileImpl = opts.execFileImpl ?? execFileAsync
    const pollMs = opts.pollMs ?? 2_000

    const proc = spawnFn(pythonBin, ["-m", "automation.muse.cli"], {
      cwd: personalWorkspaceRoot,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      env: buildSubprocessEnv(personalWorkspaceRoot, repoRoot),
    })

    return new Promise<void>((resolve, reject) => {
      let settled = false
      let stopPollingTimer: NodeJS.Timeout | null = null
      const decoder = new StringDecoder("utf8")
      let buffer = ""
      let stderrBuffer = ""

      const finish = (err?: Error) => {
        if (settled) return
        settled = true
        if (stopPollingTimer) {
          clearInterval(stopPollingTimer)
          stopPollingTimer = null
        }
        if (err) reject(err)
        else resolve()
      }

      const doCancel = async () => {
        if (settled) return
        if (proc.stdin && proc.stdin.writable) {
          try {
            proc.stdin.write(JSON.stringify({ cmd: "cancel" }) + "\n")
          } catch {
            // ignore
          }
        }
        await gracefulShutdownChild(proc, graceMs, undefined, execFileImpl)
        finish()
      }

      if (opts.shouldStop) {
        stopPollingTimer = setInterval(async () => {
          try {
            if (await opts.shouldStop!()) {
              if (stopPollingTimer) {
                clearInterval(stopPollingTimer)
                stopPollingTimer = null
              }
              await doCancel()
            }
          } catch {
            // Ignore polling errors
          }
        }, Math.min(pollMs, 1_000))
      }

      // Drain stderr to prevent pipe deadlock
      proc.stderr?.on("data", (chunk: Buffer) => {
        stderrBuffer += chunk.toString("utf8")
        if (stderrBuffer.length > 64 * 1024) {
          stderrBuffer = stderrBuffer.slice(-64 * 1024)
        }
      })

      proc.on("error", (err: Error) => {
        finish(new MuseError("INTERNAL" as MuseErrorCode, err.message))
      })

      proc.stdout?.on("data", (chunk: Buffer) => {
        if (settled) return
        buffer += decoder.write(chunk)

        // Guard buffer size BEFORE newline check to prevent unbounded stream accumulation
        if (Buffer.byteLength(buffer, "utf8") > DEFAULT_MAX_LINE_BYTES) {
          finish(
            new MuseError(
              "INTERNAL" as MuseErrorCode,
              "Line exceeded max line bytes"
            )
          )
          gracefulShutdownChild(proc, graceMs, undefined, execFileImpl)
          return
        }

        let idx: number
        while ((idx = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, idx).trim()
          buffer = buffer.slice(idx + 1)
          if (!line) continue

          let frame: CliFrame
          try {
            frame = parseCliFrame(line)
          } catch (parseErr: unknown) {
            const msg =
              parseErr instanceof Error ? parseErr.message : String(parseErr)
            finish(
              new MuseError(
                "INTERNAL" as MuseErrorCode,
                `Invalid JSON frame: ${msg}`
              )
            )
            gracefulShutdownChild(proc, graceMs, undefined, execFileImpl)
            return
          }

          if (frame.type === "result") {
            finish()
            return
          } else if (frame.type === "error") {
            finish(
              new MuseError(
                frame.code as MuseErrorCode,
                frame.message ?? frame.code
              )
            )
            return
          }
        }
      })

      proc.on("close", (code: number | null) => {
        if (!settled) {
          const stderrSnippet = stderrBuffer.trim()
            ? `: ${stderrBuffer.trim().slice(-200)}`
            : ""
          if (code === 0) {
            // When user manually closes the Chrome window, CLI exits cleanly with 0
            finish()
          } else {
            finish(
              new MuseError(
                "INTERNAL" as MuseErrorCode,
                `CLI process exited with code ${code}${stderrSnippet}`
              )
            )
          }
        }
      })

      const payload =
        JSON.stringify({
          command: "login",
          profileDir,
          maxMs: opts.maxMs,
          pollMs,
        }) + "\n"

      if (proc.stdin && proc.stdin.writable) {
        proc.stdin.write(payload, "utf8")
      }
    })
  },

  async check(
    profileDir: string,
    opts?: { hidden?: boolean } & PythonBridgeOptions
  ): Promise<"ok" | "expired"> {
    const hidden = opts?.hidden ?? true
    const personalWorkspaceRoot =
      opts?.personalWorkspaceRoot ?? findPersonalWorkspaceRoot()
    const repoRoot = opts?.repoRoot ?? findRepoRoot()
    const pythonBin =
      opts?.pythonBin ?? resolveMusePython(personalWorkspaceRoot, repoRoot)
    const spawnFn = opts?.spawnImpl ?? spawn
    const graceMs = opts?.graceMs ?? DEFAULT_GRACE_MS
    const execFileImpl = opts?.execFileImpl ?? execFileAsync

    const proc = spawnFn(pythonBin, ["-m", "automation.muse.cli"], {
      cwd: personalWorkspaceRoot,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      env: buildSubprocessEnv(personalWorkspaceRoot, repoRoot),
    })

    return new Promise<"ok" | "expired">((resolve, reject) => {
      let settled = false
      const decoder = new StringDecoder("utf8")
      let buffer = ""
      let stderrBuffer = ""

      const cleanupAndFinish = async (fn: () => void) => {
        if (settled) return
        settled = true
        fn()
        await gracefulShutdownChild(proc, graceMs, undefined, execFileImpl)
      }

      // Drain stderr to prevent pipe deadlock
      proc.stderr?.on("data", (chunk: Buffer) => {
        stderrBuffer += chunk.toString("utf8")
        if (stderrBuffer.length > 64 * 1024) {
          stderrBuffer = stderrBuffer.slice(-64 * 1024)
        }
      })

      proc.on("error", (err: Error) => {
        cleanupAndFinish(() => {
          reject(new MuseError("INTERNAL" as MuseErrorCode, err.message))
        })
      })

      proc.stdout?.on("data", (chunk: Buffer) => {
        if (settled) return
        buffer += decoder.write(chunk)

        // Guard buffer size BEFORE newline check to prevent unbounded stream accumulation
        if (Buffer.byteLength(buffer, "utf8") > DEFAULT_MAX_LINE_BYTES) {
          cleanupAndFinish(() => {
            reject(
              new MuseError(
                "INTERNAL" as MuseErrorCode,
                "Line exceeded max line bytes"
              )
            )
          })
          return
        }

        let idx: number
        while ((idx = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, idx).trim()
          buffer = buffer.slice(idx + 1)
          if (!line) continue

          let frame: CliFrame
          try {
            frame = parseCliFrame(line)
          } catch (parseErr: unknown) {
            const msg =
              parseErr instanceof Error ? parseErr.message : String(parseErr)
            cleanupAndFinish(() => {
              reject(
                new MuseError(
                  "INTERNAL" as MuseErrorCode,
                  `Invalid JSON frame: ${msg}`
                )
              )
            })
            return
          }

          if (frame.type === "result") {
            const resultData = frame.data as Record<string, unknown> | undefined
            const status = resultData?.status
            cleanupAndFinish(() => {
              if (status === "ok" || status === "expired") {
                resolve(status)
              } else {
                resolve("expired")
              }
            })
            return
          } else if (frame.type === "error") {
            cleanupAndFinish(() => {
              if (frame.code === "SESSION_EXPIRED") {
                resolve("expired")
              } else {
                reject(
                  new MuseError(
                    frame.code as MuseErrorCode,
                    frame.message ?? frame.code
                  )
                )
              }
            })
            return
          }
        }
      })

      proc.on("close", (code: number | null) => {
        if (!settled) {
          settled = true
          const stderrSnippet = stderrBuffer.trim()
            ? `: ${stderrBuffer.trim().slice(-200)}`
            : ""
          reject(
            new MuseError(
              "INTERNAL" as MuseErrorCode,
              `CLI process exited prematurely with code ${code}${stderrSnippet}`
            )
          )
        }
      })

      const payload =
        JSON.stringify({
          command: "check",
          profileDir,
          hidden,
        }) + "\n"

      if (proc.stdin && proc.stdin.writable) {
        proc.stdin.write(payload, "utf8", () => {
          proc.stdin?.end()
        })
      }
    })
  },
}
