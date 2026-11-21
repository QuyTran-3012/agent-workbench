import "server-only"

import {
  execFile,
  spawn,
  type ChildProcess,
  type SpawnOptions,
} from "node:child_process"
import * as fs from "node:fs"
import * as path from "node:path"
import { StringDecoder } from "node:string_decoder"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import {
  AdapterOutputFrameSchema,
  isSafePathSegment,
  redactLogMessage,
  type AdapterOutputFrame,
  type AdapterRequest,
} from "../contracts"

// Resolve workspace and project roots dynamically (no hardcoded drive letters)
const currentFile = fileURLToPath(import.meta.url)
const moduleDir = path.dirname(currentFile)
export const APP_ROOT = path.resolve(moduleDir, "../../../..")
export const WORKSPACE_ROOT = path.resolve(APP_ROOT, "..")
export const CRAWLERS_ROOT = path.resolve(WORKSPACE_ROOT, "crawlers")

/**
 * Resolves the python executable to use for running prompt crawlers.
 */
export function resolvePythonExecutable(): string {
  if (
    process.env.PROMPT_PYTHON_BIN &&
    fs.existsSync(process.env.PROMPT_PYTHON_BIN)
  ) {
    return path.resolve(process.env.PROMPT_PYTHON_BIN)
  }
  if (
    process.env.PROMPT_CRAWLER_PYTHON &&
    fs.existsSync(process.env.PROMPT_CRAWLER_PYTHON)
  ) {
    return path.resolve(process.env.PROMPT_CRAWLER_PYTHON)
  }
  if (
    process.env.PROMPT_PYTHON_EXECUTABLE &&
    fs.existsSync(process.env.PROMPT_PYTHON_EXECUTABLE)
  ) {
    return path.resolve(process.env.PROMPT_PYTHON_EXECUTABLE)
  }

  const isWindows = process.platform === "win32"
  const binName = isWindows ? "Scripts/python.exe" : "bin/python"
  const candidates = [
    path.resolve(WORKSPACE_ROOT, "../claude-storage-local/prompt-crawler/.venv", binName),
    path.resolve(WORKSPACE_ROOT, "crawlers/.venv", binName),
    path.resolve(WORKSPACE_ROOT, ".venv", binName),
    path.resolve(APP_ROOT, ".venv", binName),
  ]

  for (const cand of candidates) {
    if (fs.existsSync(cand)) {
      return cand
    }
  }

  // Fallback to system python if executable in PATH
  return isWindows ? "python.exe" : "python3"
}

function defaultCrawlDataRoot(): string {
  return (
    process.env.PROMPT_CRAWL_DATA_ROOT?.trim() ||
    `${process.env.CLAUDE_STORAGE_LOCAL?.trim() || "D:/claude-storage-local"}/crawling-data`
  )
}

export function resolveBrowserProfileRoot(): string {
  const envProfile = process.env.PROMPT_BROWSER_PROFILE_ROOT?.trim()
  if (envProfile) {
    return path.resolve(envProfile)
  }
  return path.resolve(defaultCrawlDataRoot(), "browser-profiles")
}

export function resolveBrowserProfileDir(
  sourceKey: string,
  customRoot?: string
): string {
  if (!isSafePathSegment(sourceKey)) {
    throw new Error("UNSAFE_SOURCE_KEY_FOR_BROWSER_PROFILE")
  }
  const root = customRoot ?? resolveBrowserProfileRoot()
  const profileDir = path.join(root, sourceKey)
  fs.mkdirSync(profileDir, { recursive: true })
  return profileDir
}

export function resolveStagingRoot(): string {
  return path.resolve(defaultCrawlDataRoot(), "staging")
}

export function resolveStagingDir(
  sourceKey: string,
  runId: string,
  customRoot?: string
): string {
  if (!isSafePathSegment(sourceKey) || !isSafePathSegment(runId)) {
    throw new Error("UNSAFE_PATH_SEGMENT_FOR_STAGING_DIR")
  }
  const root = customRoot ?? resolveStagingRoot()
  const stagingDir = path.join(root, sourceKey, runId)
  fs.mkdirSync(stagingDir, { recursive: true })
  return stagingDir
}

const execFileAsync = promisify(execFile)

const DEFAULT_TERMINATION_GRACE_MS = 3_000
const DEFAULT_MAX_PENDING_FRAMES = 64
const DEFAULT_MAX_LINE_BYTES = 16 * 1024 * 1024
const DEFAULT_MAX_STDERR_CHARS = 256 * 1024
const SNAPSHOT_TIMEOUT_MS = 1_500
const TASKKILL_TIMEOUT_MS = 3_000

const WINDOWS_TOOLHELP_SCRIPT = `
import ctypes, json
from ctypes import wintypes

class PROCESSENTRY32(ctypes.Structure):
    _fields_ = [
        ("dwSize", wintypes.DWORD),
        ("cntUsage", wintypes.DWORD),
        ("th32ProcessID", wintypes.DWORD),
        ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
        ("th32ModuleID", wintypes.DWORD),
        ("cntThreads", wintypes.DWORD),
        ("th32ParentProcessID", wintypes.DWORD),
        ("pcPriClassBase", wintypes.LONG),
        ("dwFlags", wintypes.DWORD),
        ("szExeFile", ctypes.c_char * 260),
    ]

k32 = ctypes.windll.kernel32
k32.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
k32.CreateToolhelp32Snapshot.argtypes = [wintypes.DWORD, wintypes.DWORD]
k32.CloseHandle.argtypes = [wintypes.HANDLE]
INVALID_HANDLE = ctypes.c_void_p(-1).value
h = k32.CreateToolhelp32Snapshot(0x00000002, 0)
rows = []
if h and h != INVALID_HANDLE:
    try:
        entry = PROCESSENTRY32()
        entry.dwSize = ctypes.sizeof(PROCESSENTRY32)
        if k32.Process32First(h, ctypes.byref(entry)):
            while True:
                rows.append([int(entry.th32ProcessID), int(entry.th32ParentProcessID)])
                if not k32.Process32Next(h, ctypes.byref(entry)):
                    break
    finally:
        k32.CloseHandle(h)
print(json.dumps(rows))
`.trim()

export type ProtocolFrameErrorCode =
  | "MALFORMED_OUTPUT_FRAME"
  | "INVALID_OUTPUT_FRAME"

export class ProtocolFrameError extends Error {
  readonly code: ProtocolFrameErrorCode
  readonly linePreview: string
  readonly causeDetail?: string

  constructor(
    code: ProtocolFrameErrorCode,
    message: string,
    options?: {
      linePreview?: string
      causeDetail?: string
      cause?: unknown
    }
  ) {
    super(
      message,
      options?.cause !== undefined ? { cause: options.cause } : undefined
    )
    this.name = "ProtocolFrameError"
    this.code = code
    this.linePreview = options?.linePreview ?? ""
    this.causeDetail = options?.causeDetail
  }
}

export type SpawnAdapterOptions = {
  request: AdapterRequest
  pythonBin?: string
  cwd?: string
  signal?: AbortSignal
  onFrame?: (frame: AdapterOutputFrame) => Promise<void> | void
  onStderr?: (chunk: string) => void
  timeoutMs?: number
  terminationGraceMs?: number
  maxPendingFrames?: number
  maxLineBytes?: number
  spawnImpl?: typeof spawn
}

export type SpawnAdapterResult = {
  exitCode: number
  signal: string | null
  stderr: string
  frames: AdapterOutputFrame[]
}

export type TerminateOwnedProcessTreeOptions = {
  proc?: ChildProcess | null
  pid?: number
  graceMs?: number
  pythonBin?: string
  hasExited?: () => boolean
  hasClosed?: () => boolean
}

function buildSafeLinePreview(rawLine: string, maxLen = 200): string {
  const bounded = rawLine.length > 1024 ? rawLine.slice(0, 1024) : rawLine
  const redacted = redactLogMessage(bounded)
  if (redacted.length <= maxLen) return redacted
  return `${redacted.slice(0, maxLen)}...`
}

function normalizeTerminationGraceMs(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw) || raw < 0) {
    return DEFAULT_TERMINATION_GRACE_MS
  }
  return raw
}

function normalizeMaxPendingFrames(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw) || raw < 1) {
    return DEFAULT_MAX_PENDING_FRAMES
  }
  return Math.floor(raw)
}

function isSafeTargetPid(pid: number | undefined): pid is number {
  return (
    typeof pid === "number" &&
    Number.isInteger(pid) &&
    pid > 4 &&
    pid !== process.pid
  )
}

function hasProcExitedState(proc: ChildProcess): boolean {
  return (
    (proc.exitCode !== null && proc.exitCode !== undefined) ||
    (proc.signalCode !== null && proc.signalCode !== undefined)
  )
}

/**
 * Checks whether an OS process with the given PID is still alive.
 * Protects system PIDs (`<= 4`) and the current Node worker PID.
 */
export function isProcessStillAlive(pid: number): boolean {
  if (!isSafeTargetPid(pid)) {
    return false
  }
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code
    return code === "EPERM"
  }
}

function isPythonExecutableName(candidate: string | undefined): candidate is string {
  if (!candidate) return false
  const base = path.basename(candidate).toLowerCase()
  return /^python(?:\d+(?:\.\d+)*)?(?:\.exe)?$/.test(base)
}

function collectDescendantPids(
  rootPid: number,
  pairs: ReadonlyArray<readonly [number, number]>
): number[] {
  const childrenMap = new Map<number, number[]>()
  for (const [pid, ppid] of pairs) {
    if (!isSafeTargetPid(pid) || !Number.isInteger(ppid) || pid === rootPid) {
      continue
    }
    let list = childrenMap.get(ppid)
    if (!list) {
      list = []
      childrenMap.set(ppid, list)
    }
    list.push(pid)
  }

  const descendants: number[] = []
  const visited = new Set<number>([rootPid, process.pid])
  const queue: number[] = [...(childrenMap.get(rootPid) ?? [])]

  while (queue.length > 0) {
    const curr = queue.shift()!
    if (visited.has(curr) || !isSafeTargetPid(curr)) continue
    visited.add(curr)
    descendants.push(curr)
    const nested = childrenMap.get(curr)
    if (nested) {
      for (const childPid of nested) {
        if (!visited.has(childPid)) {
          queue.push(childPid)
        }
      }
    }
  }

  return descendants
}

function buildMinimalPythonEnv(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: process.env.NODE_ENV ?? "development",
    PATH: process.env.PATH,
    SYSTEMROOT: process.env.SYSTEMROOT,
    TEMP: process.env.TEMP,
    TMP: process.env.TMP,
    HOME: process.env.HOME,
    USERPROFILE: process.env.USERPROFILE,
    APPDATA: process.env.APPDATA,
    LOCALAPPDATA: process.env.LOCALAPPDATA,
    PYTHONSAFEPATH: "1",
    PYTHONNOUSERSITE: "1",
    PYTHONUTF8: "1",
    PYTHONIOENCODING: "utf-8",
  }
}

async function snapshotOwnedDescendantsWindows(
  rootPid: number,
  pythonBin?: string
): Promise<number[]> {
  if (!isSafeTargetPid(rootPid)) return []

  const pythonCandidates: string[] = []
  if (isPythonExecutableName(pythonBin)) {
    pythonCandidates.push(pythonBin)
  }
  const resolved = resolvePythonExecutable()
  if (isPythonExecutableName(resolved) && !pythonCandidates.includes(resolved)) {
    pythonCandidates.push(resolved)
  }

  const pyEnv = buildMinimalPythonEnv()
  for (const py of pythonCandidates) {
    try {
      const { stdout } = await execFileAsync(
        py,
        ["-c", WINDOWS_TOOLHELP_SCRIPT],
        {
          env: pyEnv,
          timeout: SNAPSHOT_TIMEOUT_MS,
          windowsHide: true,
        }
      )
      const parsed: unknown = JSON.parse(stdout.trim())
      if (Array.isArray(parsed)) {
        const pairs: Array<[number, number]> = []
        for (const row of parsed) {
          if (
            Array.isArray(row) &&
            row.length >= 2 &&
            typeof row[0] === "number" &&
            typeof row[1] === "number"
          ) {
            pairs.push([row[0], row[1]])
          }
        }
        return collectDescendantPids(rootPid, pairs)
      }
    } catch {
      // Fall through to next Python candidate or PowerShell CIM
    }
  }

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId),$($_.ParentProcessId)" }',
      ],
      {
        timeout: 3_000,
        windowsHide: true,
      }
    )
    const pairs: Array<[number, number]> = []
    for (const line of stdout.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const [pidStr, ppidStr] = trimmed.split(",")
      const pid = Number(pidStr)
      const ppid = Number(ppidStr)
      if (Number.isInteger(pid) && Number.isInteger(ppid)) {
        pairs.push([pid, ppid])
      }
    }
    return collectDescendantPids(rootPid, pairs)
  } catch {
    return []
  }
}

async function runTaskkillTree(pid: number): Promise<void> {
  if (!isSafeTargetPid(pid)) return
  try {
    await execFileAsync(
      "taskkill",
      ["/PID", String(pid), "/T", "/F"],
      {
        timeout: TASKKILL_TIMEOUT_MS,
        windowsHide: true,
      }
    )
  } catch {
    // Process may have exited concurrently; ignore
  }
}

async function killRemainingWindowsDescendants(
  descendants: readonly number[]
): Promise<void> {
  const alive = descendants.filter((pid) => isProcessStillAlive(pid))
  if (alive.length === 0) return
  await Promise.allSettled(alive.map((pid) => runTaskkillTree(pid)))
}

function waitForGraceOrClose(
  graceMs: number,
  isDone: () => boolean,
  registerWake: (wake: () => void) => void,
  pollIntervalMs?: number
): Promise<void> {
  if (isDone() || graceMs <= 0) {
    return Promise.resolve()
  }

  return new Promise<void>((resolve) => {
    let finished = false
    let graceTimer: NodeJS.Timeout | null = null
    let pollTimer: NodeJS.Timeout | null = null

    const finish = () => {
      if (finished) return
      finished = true
      if (graceTimer) clearTimeout(graceTimer)
      if (pollTimer) clearInterval(pollTimer)
      resolve()
    }

    registerWake(() => {
      if (isDone()) {
        finish()
      }
    })

    graceTimer = setTimeout(finish, graceMs)

    if (pollIntervalMs && pollIntervalMs > 0) {
      pollTimer = setInterval(() => {
        if (isDone()) {
          finish()
        }
      }, pollIntervalMs)
    }
  })
}

function sendPosixSignal(
  safePid: number | undefined,
  proc: ChildProcess | null,
  sig: NodeJS.Signals,
  isExited: boolean
): void {
  // Prefer signaling the detached process group (`-pid`) so descendants receive the signal
  // even if the group leader exited first while a grandchild kept stdio open.
  let groupSignaled = false
  if (safePid !== undefined) {
    try {
      process.kill(-safePid, sig)
      groupSignaled = true
    } catch {
      groupSignaled = false
    }
  }
  if (!groupSignaled && !isExited) {
    if (proc) {
      try {
        proc.kill(sig)
      } catch {
        // ignore
      }
    } else if (safePid !== undefined) {
      try {
        process.kill(safePid, sig)
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Terminates a worker-owned subprocess and its descendant process tree with
 * graceful `SIGTERM` followed by forced `SIGKILL` / `taskkill /T /F` escalation.
 * Never checks `proc.killed`, because `proc.kill("SIGTERM")` sets `proc.killed = true`
 * synchronously even when the child ignores the signal or descendants hold pipes open.
 */
export async function terminateOwnedProcessTree(
  options: TerminateOwnedProcessTreeOptions
): Promise<void> {
  const proc = options.proc ?? null
  const rawPid = options.pid ?? proc?.pid
  const safePid = isSafeTargetPid(rawPid) ? rawPid : undefined

  if (!proc && safePid === undefined) {
    return
  }

  const graceMs = normalizeTerminationGraceMs(options.graceMs)

  let localExited = proc ? hasProcExitedState(proc) : false
  let localClosed = false

  const checkExited = (): boolean => {
    if (options.hasExited) return options.hasExited()
    if (proc) return localExited || hasProcExitedState(proc)
    return safePid !== undefined ? !isProcessStillAlive(safePid) : true
  }

  const checkClosed = (): boolean => {
    if (options.hasClosed) return options.hasClosed()
    if (proc) return localClosed
    return checkExited()
  }

  if (checkExited() && checkClosed()) {
    return
  }

  let onExitListener: (() => void) | null = null
  let onCloseListener: (() => void) | null = null
  let wakeWaiter: (() => void) | null = null

  if (proc) {
    onExitListener = () => {
      localExited = true
    }
    onCloseListener = () => {
      localExited = true
      localClosed = true
      wakeWaiter?.()
    }
    proc.once("exit", onExitListener)
    proc.once("close", onCloseListener)
  }

  try {
    // On Windows, snapshot recursive descendants BEFORE sending SIGTERM because
    // TerminateProcess kills the parent immediately while descendants may stay alive
    // holding inherited stdout pipes open, breaking post-exit `taskkill /T`.
    let ownedDescendants: number[] = []
    if (
      process.platform === "win32" &&
      safePid !== undefined &&
      isProcessStillAlive(safePid)
    ) {
      ownedDescendants = await snapshotOwnedDescendantsWindows(
        safePid,
        options.pythonBin
      )
    }

    if (checkExited() && checkClosed()) {
      if (process.platform === "win32" && ownedDescendants.length > 0) {
        await killRemainingWindowsDescendants(ownedDescendants)
      }
      return
    }

    // Phase 1: Graceful SIGTERM
    if (process.platform !== "win32") {
      sendPosixSignal(safePid, proc, "SIGTERM", checkExited())
    } else if (!checkExited()) {
      if (proc) {
        try {
          proc.kill("SIGTERM")
        } catch {
          // ignore
        }
      } else if (safePid !== undefined) {
        try {
          process.kill(safePid, "SIGTERM")
        } catch {
          // ignore
        }
      }
    }

    // Phase 2: Wait graceMs for BOTH exit and close (waking immediately on close)
    if (!checkExited() || !checkClosed()) {
      await waitForGraceOrClose(
        graceMs,
        () => checkExited() && checkClosed(),
        (wake) => {
          wakeWaiter = wake
        },
        proc ? undefined : 25
      )
      wakeWaiter = null
    }

    // Phase 3: Escalate if process hasn't exited OR pipes haven't closed
    if (!checkExited() || !checkClosed()) {
      if (process.platform !== "win32") {
        sendPosixSignal(safePid, proc, "SIGKILL", checkExited())
      } else {
        if (safePid !== undefined && !checkExited() && isProcessStillAlive(safePid)) {
          await runTaskkillTree(safePid)
        }
        if (proc && !checkExited()) {
          try {
            proc.kill("SIGKILL")
          } catch {
            // ignore
          }
        } else if (
          !proc &&
          safePid !== undefined &&
          !checkExited() &&
          isProcessStillAlive(safePid)
        ) {
          try {
            process.kill(safePid, "SIGKILL")
          } catch {
            // ignore
          }
        }
        if (ownedDescendants.length > 0) {
          await killRemainingWindowsDescendants(ownedDescendants)
        }
      }
    } else if (process.platform === "win32" && ownedDescendants.length > 0) {
      await killRemainingWindowsDescendants(ownedDescendants)
    }
  } finally {
    wakeWaiter = null
    if (proc) {
      if (onExitListener) proc.removeListener("exit", onExitListener)
      if (onCloseListener) proc.removeListener("close", onCloseListener)
    }
  }
}

/**
 * Spawns a Python adapter subprocess running `crawlers.main --request -`.
 * Streams request JSON via stdin and parses output JSONL frames in real-time
 * with strict sequential FIFO async handling, backpressure, and fail-closed
 * error propagation & process tree cleanup.
 */
export async function spawnAdapterSubprocess(
  options: SpawnAdapterOptions
): Promise<SpawnAdapterResult> {
  const pythonBin = options.pythonBin ?? resolvePythonExecutable()
  const cwd = options.cwd ?? WORKSPACE_ROOT
  const terminationGraceMs = normalizeTerminationGraceMs(
    options.terminationGraceMs
  )
  const maxPendingFrames = normalizeMaxPendingFrames(options.maxPendingFrames)
  const maxLineBytes =
    typeof options.maxLineBytes === "number" &&
    Number.isFinite(options.maxLineBytes) &&
    options.maxLineBytes >= 64
      ? Math.floor(options.maxLineBytes)
      : DEFAULT_MAX_LINE_BYTES
  const resumeWatermark = Math.max(1, Math.floor(maxPendingFrames / 2))
  const spawnImpl = options.spawnImpl ?? spawn
  const requestJson = JSON.stringify(options.request)

  const frames: AdapterOutputFrame[] = []
  const pendingQueue: AdapterOutputFrame[] = []
  const stdoutDecoder = new StringDecoder("utf8")
  const stderrDecoder = new StringDecoder("utf8")
  let stderrBuffer = ""
  let lineBuffer = ""

  const appendStderr = (chunk: string) => {
    stderrBuffer += chunk
    if (stderrBuffer.length > DEFAULT_MAX_STDERR_CHARS) {
      stderrBuffer = stderrBuffer.slice(-DEFAULT_MAX_STDERR_CHARS)
    }
  }

  return new Promise<SpawnAdapterResult>((resolve, reject) => {
    let proc: ChildProcess | null = null

    // Safe environment setup: preserve minimal runtime vars, do not leak db secrets
    const env: NodeJS.ProcessEnv = {
      ...buildMinimalPythonEnv(),
      PYTHONPATH: WORKSPACE_ROOT,
    }

    const spawnOptions: SpawnOptions = {
      cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
      ...(process.platform === "win32"
        ? { windowsHide: true }
        : { detached: true }),
    }

    try {
      proc = spawnImpl(
        pythonBin,
        ["-m", "crawlers.main", "--request", "-"],
        spawnOptions
      )
    } catch (err) {
      return reject(err)
    }

    let hasExited = hasProcExitedState(proc)
    let hasClosed = false
    let exitCodeResult: number | null = proc.exitCode ?? null
    let exitSignalResult: string | null = proc.signalCode ?? null

    let stdoutEnded = false
    let stdoutFlushed = false
    let stdoutPaused = false
    let acceptingFrames = true
    let hasFatalError = false
    let fatalError: unknown = null
    let onFrameFailed = false
    let isPumpRunning = false
    let isPumpScheduled = false
    let settled = false
    let terminationPromise: Promise<void> | null = null
    let timeoutTimer: NodeJS.Timeout | null = null
    const drainWaiters: Array<() => void> = []

    const triggerTermination = (): Promise<void> => {
      if (!terminationPromise) {
        terminationPromise = terminateOwnedProcessTree({
          proc,
          pid: proc?.pid,
          graceMs: terminationGraceMs,
          pythonBin,
          hasExited: () => hasExited || (proc ? hasProcExitedState(proc) : true),
          hasClosed: () => hasClosed,
        })
      }
      return terminationPromise
    }

    const cleanupTimersAndSignal = () => {
      if (timeoutTimer) {
        clearTimeout(timeoutTimer)
        timeoutTimer = null
      }
      if (options.signal) {
        options.signal.removeEventListener("abort", abortHandler)
      }
    }

    const notifyDrainIfIdle = () => {
      if (!isPumpRunning && !isPumpScheduled && pendingQueue.length === 0) {
        const waiters = drainWaiters.splice(0)
        for (const resolveWaiter of waiters) {
          resolveWaiter()
        }
      }
    }

    const waitForDrain = (): Promise<void> => {
      if (!isPumpRunning && !isPumpScheduled && pendingQueue.length === 0) {
        return Promise.resolve()
      }
      return new Promise<void>((resolveWaiter) => {
        drainWaiters.push(resolveWaiter)
      })
    }

    const latchFatalError = (
      err: unknown,
      opts?: { abortQueue?: boolean }
    ) => {
      if (!hasFatalError) {
        hasFatalError = true
        fatalError = err
      }
      acceptingFrames = false
      if (opts?.abortQueue) {
        onFrameFailed = true
        pendingQueue.length = 0
      }
      lineBuffer = ""
      stdoutPaused = false
      proc?.stdout?.pause?.()
      if (typeof proc?.stdout?.destroy === "function") {
        proc.stdout.destroy()
      } else {
        proc?.stdout?.resume?.()
      }
      void triggerTermination()
    }

    const pumpQueue = async () => {
      isPumpScheduled = false
      if (isPumpRunning) return
      isPumpRunning = true

      try {
        while (pendingQueue.length > 0) {
          if (onFrameFailed) {
            pendingQueue.length = 0
            break
          }
          const frame = pendingQueue[0]!
          if (options.onFrame) {
            try {
              await options.onFrame(frame)
            } catch (cbErr) {
              pendingQueue.length = 0
              latchFatalError(cbErr, { abortQueue: true })
              break
            }
          }
          pendingQueue.shift()
          if (
            stdoutPaused &&
            acceptingFrames &&
            !hasFatalError &&
            !stdoutEnded &&
            pendingQueue.length < resumeWatermark
          ) {
            stdoutPaused = false
            proc?.stdout?.resume?.()
          }
        }
      } finally {
        isPumpRunning = false
        if (pendingQueue.length > 0 && !onFrameFailed) {
          scheduleQueueDrain()
        } else {
          notifyDrainIfIdle()
        }
      }
    }

    const scheduleQueueDrain = () => {
      if (isPumpRunning || isPumpScheduled || onFrameFailed) return
      if (pendingQueue.length === 0) return
      isPumpScheduled = true
      queueMicrotask(() => {
        void pumpQueue()
      })
    }

    const processJsonlLine = (rawLine: string) => {
      if (!acceptingFrames || hasFatalError) return
      const trimmed = rawLine.trim()
      if (!trimmed) return

      let parsed: unknown
      try {
        parsed = JSON.parse(trimmed)
      } catch (parseErr) {
        const preview = buildSafeLinePreview(trimmed)
        const detail =
          parseErr instanceof Error ? parseErr.message : String(parseErr)
        latchFatalError(
          new ProtocolFrameError(
            "MALFORMED_OUTPUT_FRAME",
            `Malformed JSONL output frame from adapter subprocess: ${preview}`,
            {
              linePreview: preview,
              causeDetail: redactLogMessage(detail),
              cause: parseErr,
            }
          )
        )
        return
      }

      const validated = AdapterOutputFrameSchema.safeParse(parsed)
      if (!validated.success) {
        const preview = buildSafeLinePreview(trimmed)
        const issueSummary = redactLogMessage(
          validated.error.issues
            .map(
              (issue) =>
                `${issue.path.join(".") || "<root>"}: ${issue.message}`
            )
            .slice(0, 5)
            .join("; ")
        )
        latchFatalError(
          new ProtocolFrameError(
            "INVALID_OUTPUT_FRAME",
            `Invalid adapter output frame (${issueSummary}): ${preview}`,
            {
              linePreview: preview,
              causeDetail: issueSummary,
            }
          )
        )
        return
      }

      frames.push(validated.data)
      if (options.onFrame) {
        pendingQueue.push(validated.data)
        if (!stdoutPaused && pendingQueue.length >= maxPendingFrames) {
          stdoutPaused = true
          proc?.stdout?.pause?.()
        }
        scheduleQueueDrain()
      }
    }

    const flushStdoutBuffer = () => {
      if (stdoutFlushed) return
      stdoutFlushed = true
      stdoutEnded = true
      lineBuffer += stdoutDecoder.end()
      if (!acceptingFrames || hasFatalError) {
        lineBuffer = ""
        return
      }
      const remaining = lineBuffer
      lineBuffer = ""
      if (remaining.trim()) {
        processJsonlLine(remaining)
      }
    }

    const abortHandler = () => {
      void triggerTermination()
    }

    if (options.timeoutMs && options.timeoutMs > 0) {
      timeoutTimer = setTimeout(() => {
        void triggerTermination()
      }, options.timeoutMs)
    }

    if (options.signal) {
      if (options.signal.aborted) {
        abortHandler()
      } else {
        options.signal.addEventListener("abort", abortHandler, { once: true })
      }
    }

    proc.stdout?.on("data", (chunk: Buffer | string) => {
      if (!acceptingFrames || hasFatalError || stdoutEnded) return
      const text =
        typeof chunk === "string" ? chunk : stdoutDecoder.write(chunk)
      lineBuffer += text
      const lines = lineBuffer.split(/\r?\n/)
      lineBuffer = lines.pop() ?? ""

      for (const line of lines) {
        if (!acceptingFrames || hasFatalError) {
          break
        }
        if (Buffer.byteLength(line, "utf8") > maxLineBytes) {
          const linePreview = buildSafeLinePreview(line)
          latchFatalError(
            new ProtocolFrameError(
              "INVALID_OUTPUT_FRAME",
              `Subprocess stdout line exceeds maxLineBytes (${maxLineBytes}): ${linePreview}`,
              { linePreview }
            ),
            { abortQueue: true }
          )
          return
        }
        processJsonlLine(line)
      }

      if (
        acceptingFrames &&
        !hasFatalError &&
        Buffer.byteLength(lineBuffer, "utf8") > maxLineBytes
      ) {
        const linePreview = buildSafeLinePreview(lineBuffer)
        latchFatalError(
          new ProtocolFrameError(
            "INVALID_OUTPUT_FRAME",
            `Subprocess stdout buffer exceeds maxLineBytes (${maxLineBytes}) without newline: ${linePreview}`,
            { linePreview }
          ),
          { abortQueue: true }
        )
      }
    })

    proc.stdout?.on("end", () => {
      flushStdoutBuffer()
    })

    proc.stdout?.on("error", () => {
      // Ignore stream teardown errors when subprocess is killed/aborted
    })

    proc.stderr?.on("data", (chunk: Buffer | string) => {
      const text =
        typeof chunk === "string" ? chunk : stderrDecoder.write(chunk)
      const sanitized = redactLogMessage(text)
      appendStderr(sanitized)
      if (options.onStderr) {
        options.onStderr(sanitized)
      }
    })

    proc.stderr?.on("end", () => {
      const tail = stderrDecoder.end()
      if (tail) {
        const sanitized = redactLogMessage(tail)
        appendStderr(sanitized)
        if (options.onStderr) {
          options.onStderr(sanitized)
        }
      }
    })

    proc.stderr?.on("error", () => {
      // Ignore stream teardown errors
    })

    proc.on("exit", (code, sig) => {
      hasExited = true
      if (code !== null && code !== undefined) {
        exitCodeResult = code
      }
      if (sig !== null && sig !== undefined) {
        exitSignalResult = sig
      }
    })

    proc.on("error", (err) => {
      cleanupTimersAndSignal()
      acceptingFrames = false
      if (settled) return
      settled = true
      if (hasFatalError) {
        reject(fatalError)
      } else {
        reject(err)
      }
    })

    proc.on("close", (code, sig) => {
      hasExited = true
      hasClosed = true
      if (exitCodeResult === null && code !== null && code !== undefined) {
        exitCodeResult = code
      }
      if (exitSignalResult === null && sig !== null && sig !== undefined) {
        exitSignalResult = sig
      }

      cleanupTimersAndSignal()
      flushStdoutBuffer()

      void (async () => {
        await waitForDrain()
        if (terminationPromise) {
          await terminationPromise
        }
        if (settled) return
        settled = true
        if (hasFatalError) {
          reject(fatalError)
          return
        }
        const finalSignal = exitSignalResult ?? null
        const finalExitCode = exitCodeResult ?? (finalSignal ? 1 : 0)
        resolve({
          exitCode: finalExitCode,
          signal: finalSignal,
          stderr: stderrBuffer,
          frames,
        })
      })()
    })

    proc.stdin?.on?.("error", () => {
      // Ignore EPIPE/destroyed stdin if subprocess exits or fails closed early
    })

    try {
      proc.stdin?.write(requestJson, "utf-8", () => {
        try {
          proc?.stdin?.end()
        } catch {
          // ignore
        }
      })
    } catch {
      // ignore synchronous write failure on already-closed stdin
    }
  })
}
