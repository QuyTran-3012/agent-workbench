import type { PrismaClient } from "@/generated/prisma/client"
import {
  defaultProcessExecutor,
  resolveClaudeBinary,
  type ProcessExecutor,
} from "./adapters/claude"
import { resolveAgyBinary } from "./adapters/agy"
import { resolveCodexBinary } from "./adapters/codex"

export const USAGE_CLIS = ["claude", "agy", "codex"] as const
export type UsageCli = (typeof USAGE_CLIS)[number]

export interface UsageWindow {
  /** "5h" is the short window, "week" the weekly one. */
  key: "5h" | "week"
  /** Model group or scope, for example "Gemini" or "all models". */
  group: string | null
  usedPercent: number
  /** ISO time when known. */
  resetsAt: string | null
  /** Raw reset text when the CLI gives no machine-readable time. */
  resetsText: string | null
}

export interface CliUsageResult {
  cli: UsageCli
  windows: UsageWindow[]
  error: string | null
  checkedAt: string
}

export function isUsageCli(value: string): value is UsageCli {
  return (USAGE_CLIS as readonly string[]).includes(value)
}

function clampPercent(n: number): number {
  return Math.min(100, Math.max(0, Math.round(n * 10) / 10))
}

/** Parses the text printed by `claude -p /usage`. */
export function parseClaudeUsage(text: string): UsageWindow[] {
  const windows: UsageWindow[] = []
  const re = /^Current (session|week)(?: \(([^)]+)\))?:\s*(\d+(?:\.\d+)?)% used(?:\s*·\s*resets\s+(.+?))?\s*$/gim
  for (const m of text.matchAll(re)) {
    windows.push({
      key: m[1].toLowerCase() === "session" ? "5h" : "week",
      group: m[2] ?? null,
      usedPercent: clampPercent(Number(m[3])),
      resetsAt: null,
      resetsText: m[4] ?? null,
    })
  }
  return windows
}

/** Parses the JSON printed by `agy -p /usage --output-format json`. */
export function parseAgyUsage(stdout: string): UsageWindow[] {
  const reply = JSON.parse(stdout) as {
    status?: string
    command?: { name?: string; data?: { groups?: unknown } }
  }
  if (reply.status !== "SUCCESS" || reply.command?.name !== "usage") {
    throw new Error("agy did not return /usage data")
  }
  const groups = reply.command.data?.groups
  if (!Array.isArray(groups)) throw new Error("agy /usage has no groups")
  const windows: UsageWindow[] = []
  for (const g of groups as Array<{ name?: string; buckets?: unknown[] }>) {
    const name = String(g.name ?? "").replace(/ models$/i, "") || null
    for (const b of (g.buckets ?? []) as Array<{
      window?: string
      id?: string
      remaining_fraction?: unknown
      reset_time?: string | null
    }>) {
      if (typeof b.remaining_fraction !== "number") continue
      const w = b.window ?? b.id
      if (w !== "5h" && w !== "weekly") continue
      windows.push({
        key: w === "5h" ? "5h" : "week",
        group: name,
        usedPercent: clampPercent((1 - b.remaining_fraction) * 100),
        resetsAt: b.reset_time ?? null,
        resetsText: null,
      })
    }
  }
  return windows
}

/** Parses the `account/rateLimits/read` result of `codex app-server`. */
export function parseCodexUsage(result: unknown): UsageWindow[] {
  const limits = (result as { rateLimits?: Record<string, unknown> } | null)?.rateLimits
  if (!limits) throw new Error("codex returned no rate limits")
  const windows: UsageWindow[] = []
  for (const slot of ["primary", "secondary"] as const) {
    const w = limits[slot] as
      | { usedPercent?: number; windowDurationMins?: number; resetsAt?: number | null }
      | null
      | undefined
    if (!w || typeof w.usedPercent !== "number") continue
    const mins = w.windowDurationMins ?? (slot === "primary" ? 300 : 10080)
    windows.push({
      key: mins >= 1440 ? "week" : "5h",
      group: null,
      usedPercent: clampPercent(w.usedPercent),
      resetsAt: w.resetsAt ? new Date(w.resetsAt * 1000).toISOString() : null,
      resetsText: null,
    })
  }
  return windows
}

async function readClaude(executor: ProcessExecutor): Promise<UsageWindow[]> {
  const bin = await resolveClaudeBinary(undefined, executor)
  if (!bin) throw new Error("claude binary not found")
  const res = await executor(bin, ["-p", "/usage", "--output-format", "json"], {
    timeoutMs: 45_000,
    cwd: "/tmp",
  })
  if (res.exitCode !== 0) throw new Error(`claude exited ${res.exitCode}`)
  const reply = JSON.parse(res.stdout) as { result?: string }
  const windows = parseClaudeUsage(reply.result ?? "")
  if (windows.length === 0) throw new Error("claude /usage returned no usage lines")
  return windows
}

async function readAgy(executor: ProcessExecutor): Promise<UsageWindow[]> {
  const bin = await resolveAgyBinary(undefined, executor)
  if (!bin) throw new Error("agy binary not found")
  const res = await executor(
    bin,
    ["-p", "/usage", "--output-format", "json", "--print-timeout", "30s"],
    { timeoutMs: 40_000, cwd: "/tmp" }
  )
  if (res.exitCode !== 0) throw new Error(`agy exited ${res.exitCode}`)
  const windows = parseAgyUsage(res.stdout)
  if (windows.length === 0) throw new Error("agy /usage returned no windows")
  return windows
}

async function readCodex(executor: ProcessExecutor): Promise<UsageWindow[]> {
  const bin = await resolveCodexBinary(undefined, executor)
  if (!bin) throw new Error("codex binary not found")
  const { spawn } = await import("node:child_process")
  const result = await new Promise<unknown>((resolve, reject) => {
    const child = spawn(bin, ["app-server"], { stdio: ["pipe", "pipe", "ignore"] })
    let buf = ""
    const send = (o: unknown) => child.stdin.write(JSON.stringify(o) + "\n")
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error("codex app-server did not answer within 30s"))
    }, 30_000)
    child.on("error", (e) => {
      clearTimeout(timer)
      reject(e)
    })
    child.stdout.on("data", (d: Buffer) => {
      buf += d.toString()
      let i: number
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i)
        buf = buf.slice(i + 1)
        if (!line.trim()) continue
        let m: { id?: number; error?: { message?: string }; result?: unknown }
        try {
          m = JSON.parse(line)
        } catch {
          continue
        }
        if (m.id === 1) {
          if (m.error) {
            clearTimeout(timer)
            child.kill()
            return reject(new Error(`codex initialize failed: ${m.error.message}`))
          }
          send({ method: "initialized" })
          send({ id: 2, method: "account/rateLimits/read", params: null })
        } else if (m.id === 2) {
          clearTimeout(timer)
          child.kill()
          if (m.error) return reject(new Error(`codex rate limits failed: ${m.error.message}`))
          resolve(m.result)
        }
      }
    })
    send({
      id: 1,
      method: "initialize",
      params: { clientInfo: { name: "ai-office", title: "ai-office", version: "0.1.0" } },
    })
  })
  const windows = parseCodexUsage(result)
  if (windows.length === 0) throw new Error("codex returned no usage windows")
  return windows
}

export async function readCliUsage(
  cli: UsageCli,
  executor: ProcessExecutor = defaultProcessExecutor
): Promise<CliUsageResult> {
  const checkedAt = new Date().toISOString()
  try {
    const windows =
      cli === "claude"
        ? await readClaude(executor)
        : cli === "agy"
          ? await readAgy(executor)
          : await readCodex(executor)
    return { cli, windows, error: null, checkedAt }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return { cli, windows: [], error: message.slice(0, 300), checkedAt }
  }
}

/** Reads all three CLIs and stores one row per CLI. Runs on the worker host only. */
export async function refreshCliUsage(
  db: PrismaClient,
  executor: ProcessExecutor = defaultProcessExecutor
): Promise<CliUsageResult[]> {
  const results = await Promise.all(USAGE_CLIS.map((cli) => readCliUsage(cli, executor)))
  for (const r of results) {
    const data = {
      windows: r.windows as unknown as object,
      error: r.error,
      checkedAt: new Date(r.checkedAt),
    }
    await db.aiOfficeCliUsage.upsert({
      where: { cli: r.cli },
      create: { cli: r.cli, ...data },
      update: data,
    })
  }
  return results
}

export async function getCliUsage(
  db: PrismaClient
): Promise<Record<UsageCli, CliUsageResult | null>> {
  const rows = await db.aiOfficeCliUsage.findMany()
  const out: Record<UsageCli, CliUsageResult | null> = { claude: null, agy: null, codex: null }
  for (const row of rows) {
    if (!isUsageCli(row.cli)) continue
    out[row.cli] = {
      cli: row.cli,
      windows: Array.isArray(row.windows) ? (row.windows as unknown as UsageWindow[]) : [],
      error: row.error,
      checkedAt: row.checkedAt.toISOString(),
    }
  }
  return out
}
