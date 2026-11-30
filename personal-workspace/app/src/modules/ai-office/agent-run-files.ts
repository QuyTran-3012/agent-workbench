import "server-only"

import * as fs from "node:fs"
import * as path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import { DEFAULT_ARTIFACTS_ROOT, assertSafeArtifactPath } from "./artifacts"
import { redactSecrets } from "./adapters/claude"
import { createHash } from "node:crypto"
import { summarizeReceipts, type ReceiptSummary } from "./run-context-view"
import { emptyStageSummary, readStageSummary, type StageSummary } from "./stage-summary"

export type { StageSummary } from "./stage-summary"

export class InvalidAgentRunFileError extends Error {
  constructor(name: string) {
    super(`Invalid agent run file: '${name}'`)
    this.name = "InvalidAgentRunFileError"
  }
}

export type AgentRunAttempt = {
  id: string
  attempt: number | null
  status: string
  cli: string
  role: string
  model?: string | null
  effort?: string | null
  startedAt: string
  endedAt: string | null
  durationMs: number | null
  exitCode: number | null
  errorKind: string | null
  reason: string | null
  /** Skills the stage ran with: from run.started (new runs) or skill.loaded events (older runs). */
  skills: string[]
  inputTokens: number | null
  outputTokens: number | null
  cachedTokens: number | null
  costUsd: number | null
  files: {
    prompt: boolean
    outputs: string[]
    stdout: boolean
    stderr: boolean
  }
  events: Array<{
    type: string
    createdAt: string
    message: string | null
  }>
  summary?: StageSummary
}

export interface StageAttemptsResult {
  attempts: AgentRunAttempt[]
  totals: {
    runs: number
    inputTokens: number
    outputTokens: number
    cachedTokens: number
    costUsd: number | null
  }
}

export type StageAttemptsDb = {
  aiOfficeAgentRun: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    findMany: (args: any) => Promise<any[]>
  }
  aiOfficeEvent: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    findMany: (args: any) => Promise<any[]>
  }
}

export async function listStageAttempts(
  db: PrismaClient | StageAttemptsDb,
  options: { taskId?: string; requestId?: string; stage: string },
  root: string = DEFAULT_ARTIFACTS_ROOT
): Promise<StageAttemptsResult> {
  const whereClause: Record<string, unknown> = {
    stage: options.stage,
  }

  if (options.taskId) {
    whereClause.taskRun = { taskId: options.taskId }
  } else if (options.requestId) {
    whereClause.requestId = options.requestId
  }

  const runs = await db.aiOfficeAgentRun.findMany({
    where: whereClause,
    include: {
      taskRun: {
        select: {
          taskId: true,
          attempt: true,
        },
      },
    },
    orderBy: {
      startedAt: "asc",
    },
  })

  // One query for events matching the task or request
  let events: Array<{
    type: string
    createdAt: Date | string
    payload: unknown
    runId?: string | null
  }> = []

  if (options.taskId) {
    events = await db.aiOfficeEvent.findMany({
      where: { taskId: options.taskId },
      orderBy: { createdAt: "asc" },
    })
  } else if (options.requestId) {
    events = await db.aiOfficeEvent.findMany({
      where: { requestId: options.requestId },
      orderBy: { createdAt: "asc" },
    })
  }

  const runIds = new Set(runs.map((r: { id: string }) => r.id))
  const eventsByRunId = new Map<
    string,
    Array<{
      type: string
      createdAt: string
      message: string | null
      isFailedOrBlocked: boolean
      rawReason: string | null
    }>
  >()
  const skillsByRunId = new Map<string, Set<string>>()
  const modelByRunId = new Map<string, string | null>()
  const effortByRunId = new Map<string, string | null>()

  for (const run of runs) {
    eventsByRunId.set(run.id, [])
  }

  for (const ev of events) {
    const payload = (
      ev.payload && typeof ev.payload === "object" ? ev.payload : {}
    ) as Record<string, unknown>
    const agentRunId =
      typeof payload.agentRunId === "string" ? payload.agentRunId : ev.runId
    if (agentRunId && runIds.has(agentRunId)) {
      const skillSet = skillsByRunId.get(agentRunId) ?? new Set<string>()
      if (Array.isArray(payload.skills)) {
        for (const sk of payload.skills) if (typeof sk === "string") skillSet.add(sk)
      }
      if (ev.type === "skill.loaded" && typeof payload.skill === "string") skillSet.add(payload.skill)
      skillsByRunId.set(agentRunId, skillSet)
      if (ev.type === "run.started") {
        if (!modelByRunId.has(agentRunId)) {
          modelByRunId.set(agentRunId, typeof payload.model === "string" ? payload.model : null)
        }
        if (!effortByRunId.has(agentRunId)) {
          effortByRunId.set(agentRunId, typeof payload.effort === "string" ? payload.effort : null)
        }
      }
      const rawMsg = payload.reason ?? payload.message ?? null
      let message: string | null = null
      if (rawMsg != null) {
        const redacted = redactSecrets(String(rawMsg))
        message = redacted.length > 300 ? redacted.slice(0, 300) : redacted
      }
      const isFailedOrBlocked =
        ev.type === "run.failed" || ev.type === "task.blocked"
      const rawReason =
        payload.reason != null ? redactSecrets(String(payload.reason)) : null
      const createdAtStr =
        ev.createdAt instanceof Date
          ? ev.createdAt.toISOString()
          : String(ev.createdAt)

      eventsByRunId.get(agentRunId)!.push({
        type: ev.type,
        createdAt: createdAtStr,
        message,
        isFailedOrBlocked,
        rawReason,
      })
    }
  }

  const attempts: AgentRunAttempt[] = await Promise.all(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    runs.map(async (run: any) => {
      const runEvents = eventsByRunId.get(run.id) ?? []
      const failedOrBlockedEvents = runEvents.filter(
        (e) => e.isFailedOrBlocked && e.rawReason !== null
      )
      const latestFailedOrBlocked =
        failedOrBlockedEvents[failedOrBlockedEvents.length - 1]
      const reason = latestFailedOrBlocked?.rawReason ?? null

      const taskId = options.taskId ?? run.taskRun?.taskId
      const requestId = options.requestId ?? run.requestId

      let prompt = false
      let stdout = false
      let stderr = false
      let outputs: string[] = []
      let summary: StageSummary = emptyStageSummary()

      let relDir: string | null = null
      if (taskId) {
        relDir = path.posix.join(taskId, run.id)
      } else if (requestId) {
        relDir = path.posix.join("planning", requestId, run.id)
      }

      if (relDir) {
        try {
          const runDir = assertSafeArtifactPath(root, relDir)
          const stat = await fs.promises.stat(runDir).catch(() => null)
          if (stat && stat.isDirectory()) {
            const promptStat = await fs.promises
              .stat(path.join(runDir, "prompt.md"))
              .catch(() => null)
            prompt = Boolean(promptStat && promptStat.isFile())

            const rootStdoutStat = await fs.promises
              .stat(path.join(runDir, "stdout.log"))
              .catch(() => null)
            const rootStderrStat = await fs.promises
              .stat(path.join(runDir, "stderr.log"))
              .catch(() => null)
            stdout = Boolean(rootStdoutStat && rootStdoutStat.isFile())
            stderr = Boolean(rootStderrStat && rootStderrStat.isFile())

            const outDir = path.join(runDir, "out")
            const outStat = await fs.promises.stat(outDir).catch(() => null)
            if (outStat && outStat.isDirectory()) {
              const entries = await fs.promises.readdir(outDir)
              stdout = stdout || entries.includes("stdout.log")
              stderr = stderr || entries.includes("stderr.log")
              outputs = entries
                .filter(
                  (name) => name !== "stdout.log" && name !== "stderr.log"
                )
                .sort()
            }

            summary = await readStageSummary(runDir)
          }
        } catch {
          // If directory missing or path traversal, keep defaults
        }
      }

      const startedAtDate =
        run.startedAt instanceof Date ? run.startedAt : new Date(run.startedAt)
      const endedAtDate = run.endedAt
        ? run.endedAt instanceof Date
          ? run.endedAt
          : new Date(run.endedAt)
        : null
      const durationMs = endedAtDate
        ? Math.max(0, endedAtDate.getTime() - startedAtDate.getTime())
        : null

      return {
        id: run.id,
        attempt: run.taskRun?.attempt ?? null,
        status: run.status,
        cli: run.cli,
        role: run.role,
        model: modelByRunId.get(run.id) ?? null,
        effort: effortByRunId.get(run.id) ?? null,
        startedAt: startedAtDate.toISOString(),
        endedAt: endedAtDate ? endedAtDate.toISOString() : null,
        durationMs,
        exitCode: run.exitCode ?? null,
        errorKind: run.errorKind ?? null,
        reason,
        skills: [...(skillsByRunId.get(run.id) ?? [])].sort(),
        inputTokens: run.inputTokens ?? null,
        outputTokens: run.outputTokens ?? null,
        cachedTokens: run.cachedTokens ?? null,
        costUsd: run.costUsd ?? null,
        files: {
          prompt,
          outputs,
          stdout,
          stderr,
        },
        events: runEvents.map((e) => ({
          type: e.type,
          createdAt: e.createdAt,
          message: e.message,
        })),
        summary,
      }
    })
  )

  let totalInputTokens = 0
  let totalOutputTokens = 0
  let totalCachedTokens = 0
  let totalCost: number | null = null
  let anyCost = false

  for (const att of attempts) {
    totalInputTokens += att.inputTokens ?? 0
    totalOutputTokens += att.outputTokens ?? 0
    totalCachedTokens += att.cachedTokens ?? 0
    if (att.costUsd !== null && att.costUsd !== undefined) {
      anyCost = true
      totalCost = (totalCost ?? 0) + att.costUsd
    }
  }

  return {
    attempts,
    totals: {
      runs: attempts.length,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      cachedTokens: totalCachedTokens,
      costUsd: anyCost ? totalCost : null,
    },
  }
}

export async function readAgentRunFile(
  run: { id: string; taskId?: string | null; requestId?: string | null },
  name: string,
  root: string = DEFAULT_ARTIFACTS_ROOT
): Promise<{ name: string; content: string; size: number; truncated: boolean } | null> {
  const isPrompt = name === "prompt.md"
  const isRootLog = name === "stdout.log" || name === "stderr.log"
  const isOut = name.startsWith("out/")
  if (!isPrompt && !isRootLog && !isOut) {
    throw new InvalidAgentRunFileError(name)
  }
  if (isOut) {
    const basename = name.slice(4)
    if (
      basename === "." ||
      basename === ".." ||
      !/^[A-Za-z0-9._-]+$/.test(basename)
    ) {
      throw new InvalidAgentRunFileError(name)
    }
  }

  const candidateNames = [name]
  if (isRootLog) {
    candidateNames.push(`out/${name}`)
  } else if (name === "out/stdout.log") {
    candidateNames.push("stdout.log")
  } else if (name === "out/stderr.log") {
    candidateNames.push("stderr.log")
  }

  let fullPath: string | null = null
  let stat: fs.Stats | null = null

  for (const candidate of candidateNames) {
    let relPath: string
    if (run.taskId) {
      relPath = path.posix.join(run.taskId, run.id, candidate)
    } else if (run.requestId) {
      relPath = path.posix.join("planning", run.requestId, run.id, candidate)
    } else {
      throw new InvalidAgentRunFileError(name)
    }

    let resolvedPath: string
    try {
      resolvedPath = assertSafeArtifactPath(root, relPath)
    } catch {
      throw new InvalidAgentRunFileError(name)
    }

    try {
      const candidateStat = await fs.promises.stat(resolvedPath)
      if (candidateStat.isFile()) {
        fullPath = resolvedPath
        stat = candidateStat
        break
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw err
      }
    }
  }

  if (!fullPath || !stat) {
    return null
  }

  const MAX_BYTES = 512 * 1024
  const size = stat.size
  let truncated = false
  let rawContent: string

  if (size <= MAX_BYTES) {
    const buf = await fs.promises.readFile(fullPath)
    rawContent = buf.toString("utf-8")
  } else {
    truncated = true
    const buf = Buffer.alloc(MAX_BYTES)
    const fd = await fs.promises.open(fullPath, "r")
    try {
      if (name.endsWith(".log")) {
        // Keep the last 512 KB
        await fd.read(buf, 0, MAX_BYTES, size - MAX_BYTES)
      } else {
        // Keep the first 512 KB
        await fd.read(buf, 0, MAX_BYTES, 0)
      }
    } finally {
      await fd.close()
    }
    rawContent = buf.toString("utf-8")
  }

  return {
    name,
    content: redactSecrets(rawContent),
    size,
    truncated,
  }
}

const RECEIPTS_MAX_BYTES = 256 * 1024

/**
 * Receipt summary of the latest verification run. Only the server-written artifact row path is
 * read, it must stay inside the artifacts root, be a regular file under the size cap and match
 * the registered sha256. Anything else yields unknown/unverified.
 * `artifacts` must be ordered newest first and already scoped to the task.
 */
export async function loadLatestReceiptSummary(
  artifacts: { path: string; sha256: string; producedByRunId?: string | null }[],
  agentRunIds: Iterable<string>,
  root: string = DEFAULT_ARTIFACTS_ROOT
): Promise<ReceiptSummary> {
  const owned = new Set(agentRunIds)
  const row = artifacts.find(
    (a) => a.producedByRunId && owned.has(a.producedByRunId) && a.path.split(/[\\/]/).pop() === "verification-receipts.json"
  )
  if (!row) return summarizeReceipts(undefined)
  try {
    const base = path.resolve(root)
    const full = path.resolve(row.path)
    const rel = path.relative(base, full)
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return summarizeReceipts(undefined)
    const lst = await fs.promises.lstat(full)
    if (!lst.isFile() || lst.size > RECEIPTS_MAX_BYTES) return summarizeReceipts(undefined)
    const buf = await fs.promises.readFile(full)
    if (buf.length > RECEIPTS_MAX_BYTES) return summarizeReceipts(undefined)
    if (createHash("sha256").update(buf).digest("hex") !== row.sha256) return summarizeReceipts(undefined)
    const parsed: unknown = JSON.parse(buf.toString("utf-8"))
    return Array.isArray(parsed) ? summarizeReceipts(parsed) : summarizeReceipts(undefined)
  } catch {
    return summarizeReceipts(undefined)
  }
}
