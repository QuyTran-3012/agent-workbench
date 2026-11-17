import "server-only"

import type { PrismaClient } from "@/generated/prisma/client"
import { prisma as defaultDb } from "@/server/db"
import {
  type CliKind,
  type CliStatus,
  type CliHealthCheckResult,
  type ProcessExecutor,
  checkClaudeHealth,
  redactSecrets,
} from "./adapters/claude"
import { checkAgyHealth } from "./adapters/agy"
import { checkCodexHealth } from "./adapters/codex"

export type { CliKind, CliStatus, CliHealthCheckResult }

export type CliName = "claude" | "agy" | "codex"

export const SUPPORTED_CLIS: readonly CliName[] = ["claude", "agy", "codex"] as const
export const MAX_CLI_CHECKS_RETENTION = 50

// In-memory active check tracking for duplicate prevention (dedup / job không trùng)
const activeChecks = new Set<string>()

export function isCliName(val: string): val is CliName {
  return SUPPORTED_CLIS.includes(val as CliName)
}

export class CliCheckInProgressError extends Error {
  readonly code = "CHECK_IN_PROGRESS"
  constructor(public readonly cli: CliName, public readonly kind: CliKind) {
    super(`A ${kind} check for CLI '${cli}' is currently in progress`)
    this.name = "CliCheckInProgressError"
  }
}

export class CliNotReadyError extends Error {
  readonly code = "CLI_NOT_READY"
  constructor(public readonly cli: CliName, public readonly reason: string) {
    super(`CLI '${cli}' is not ready for execution: ${reason}`)
    this.name = "CliNotReadyError"
  }
}

export interface RunCliHealthCheckOptions {
  db?: PrismaClient
  timeoutMs?: number
  executor?: ProcessExecutor
  customBinaryPath?: string
  skipPersist?: boolean
}

/**
 * Execute health check for a specific CLI and persist to database.
 * Enforces deduplication: cannot run multiple checks concurrently for the same CLI.
 * Enforces retention: keeps at most 50 most recent records per CLI.
 */
export async function runCliHealthCheck(
  cli: CliName,
  kind: CliKind = "quick",
  options: RunCliHealthCheckOptions = {}
): Promise<CliHealthCheckResult> {
  const checkKey = `${cli}:${kind}`
  if (activeChecks.has(checkKey)) {
    throw new CliCheckInProgressError(cli, kind)
  }

  activeChecks.add(checkKey)
  try {
    let result: CliHealthCheckResult
    const checkOpts = {
      kind,
      timeoutMs: options.timeoutMs,
      executor: options.executor,
      customBinaryPath: options.customBinaryPath,
    }

    switch (cli) {
      case "claude":
        result = await checkClaudeHealth(checkOpts)
        break
      case "agy":
        result = await checkAgyHealth(checkOpts)
        break
      case "codex":
        result = await checkCodexHealth(checkOpts)
        break
    }

    if (!options.skipPersist) {
      const db = options.db ?? defaultDb
      await persistCliCheck(db, result)
      await pruneCliCheckHistory(db, cli, MAX_CLI_CHECKS_RETENTION)
    }

    return result
  } finally {
    activeChecks.delete(checkKey)
  }
}

/**
 * Persist health check result into ai_office_clone_cli_checks table.
 */
export async function persistCliCheck(
  db: PrismaClient,
  result: CliHealthCheckResult
) {
  return await db.aiOfficeCloneCliCheck.create({
    data: {
      cli: result.cli,
      kind: result.kind,
      binaryPath: result.binaryPath,
      version: result.version,
      expectedVersion: result.expectedVersion,
      authOk: result.authOk,
      status: result.status,
      durationMs: Math.round(result.durationMs),
      error: result.error ? redactSecrets(result.error) : null,
      checkedAt: new Date(result.checkedAt),
    },
  })
}

/**
 * Prune check history to keep only the newest `maxKeep` entries for a given CLI.
 */
export async function pruneCliCheckHistory(
  db: PrismaClient,
  cli: CliName,
  maxKeep: number = MAX_CLI_CHECKS_RETENTION
): Promise<number> {
  // Find IDs of checks to keep
  const keepRecords = await db.aiOfficeCloneCliCheck.findMany({
    where: { cli },
    orderBy: { checkedAt: "desc" },
    take: maxKeep,
    select: { id: true },
  })

  const keepIds = keepRecords.map((r) => r.id)
  if (keepIds.length === 0) return 0

  const deleteResult = await db.aiOfficeCloneCliCheck.deleteMany({
    where: {
      cli,
      id: { notIn: keepIds },
    },
  })

  return deleteResult.count
}

/**
 * Run quick health checks across all supported CLIs (zero-quota).
 */
export async function runAllCliHealthChecks(
  kind: CliKind = "quick",
  options: RunCliHealthCheckOptions = {}
): Promise<Record<CliName, CliHealthCheckResult>> {
  const results: Partial<Record<CliName, CliHealthCheckResult>> = {}

  for (const cli of SUPPORTED_CLIS) {
    results[cli] = await runCliHealthCheck(cli, kind, options)
  }

  return results as Record<CliName, CliHealthCheckResult>
}

/**
 * Retrieve latest health check for each CLI from database.
 */
export async function getLatestCliChecks(
  db: PrismaClient = defaultDb
): Promise<Record<CliName, CliHealthCheckResult | null>> {
  const records = await Promise.all(
    SUPPORTED_CLIS.map(async (cli) => {
      const latest = await db.aiOfficeCloneCliCheck.findFirst({
        where: { cli },
        orderBy: { checkedAt: "desc" },
      })

      if (!latest) return [cli, null] as const

      const result: CliHealthCheckResult = {
        cli: latest.cli as CliName,
        kind: latest.kind as CliKind,
        binaryPath: latest.binaryPath,
        version: latest.version,
        expectedVersion: latest.expectedVersion ?? "",
        authOk: latest.authOk,
        status: latest.status as CliStatus,
        durationMs: latest.durationMs,
        error: latest.error,
        checkedAt: latest.checkedAt.toISOString(),
      }

      return [cli, result] as const
    })
  )

  return Object.fromEntries(records) as Record<CliName, CliHealthCheckResult | null>
}

/**
 * Retrieve check history for a specific CLI (up to 50 items).
 */
export async function getCliCheckHistory(
  cli: CliName,
  limit: number = MAX_CLI_CHECKS_RETENTION,
  db: PrismaClient = defaultDb
) {
  const records = await db.aiOfficeCloneCliCheck.findMany({
    where: { cli },
    orderBy: { checkedAt: "desc" },
    take: Math.min(Math.max(1, limit), MAX_CLI_CHECKS_RETENTION),
  })

  return records.map((r) => ({
    id: r.id,
    cli: r.cli as CliName,
    kind: r.kind as CliKind,
    binaryPath: r.binaryPath,
    version: r.version,
    expectedVersion: r.expectedVersion,
    authOk: r.authOk,
    status: r.status as CliStatus,
    durationMs: r.durationMs,
    error: r.error,
    checkedAt: r.checkedAt.toISOString(),
  }))
}

/**
 * Fail-closed readiness verification helper.
 * Used by Task Start / Resume / Retry to ensure the target CLI is healthy.
 * Fails closed when binary is missing, auth is unverified/false, version is missing or mismatched,
 * expectedVersion is missing or blank, or status is not strictly 'ok'.
 */
export function isCliReadyForExecution(
  check:
    | CliHealthCheckResult
    | {
        binaryPath: string | null
        version?: string | null
        expectedVersion?: string | null
        authOk: boolean | null
        status: string
      }
): boolean {
  if (!check.binaryPath) return false
  if (check.authOk !== true) return false
  if (check.status !== "ok") return false
  if (!check.version || !check.version.trim()) return false
  if (!check.expectedVersion || !check.expectedVersion.trim()) return false
  if (check.version.trim() !== check.expectedVersion.trim()) return false
  return true
}

/**
 * Assert that a CLI is ready, or throw CliNotReadyError.
 * Strictly enforces fail-closed execution rules.
 */
export function assertCliReady(
  cli: CliName,
  check:
    | CliHealthCheckResult
    | {
        binaryPath: string | null
        version?: string | null
        expectedVersion?: string | null
        authOk: boolean | null
        status: string
        error?: string | null
      }
    | null
    | undefined
): void {
  if (!check) {
    throw new CliNotReadyError(cli, "No health check has been performed yet")
  }
  if (!check.binaryPath) {
    throw new CliNotReadyError(cli, "CLI executable binary is missing")
  }
  if (check.authOk !== true) {
    throw new CliNotReadyError(cli, "CLI is not authenticated or auth status is unverified")
  }
  if (!check.version || !check.version.trim()) {
    throw new CliNotReadyError(cli, "CLI version could not be detected")
  }
  if (!check.expectedVersion || !check.expectedVersion.trim()) {
    throw new CliNotReadyError(cli, "CLI expected version is missing or blank")
  }
  if (check.version.trim() !== check.expectedVersion.trim()) {
    throw new CliNotReadyError(
      cli,
      `CLI version mismatch: detected '${check.version}', expected '${check.expectedVersion}'`
    )
  }
  if (check.status !== "ok") {
    throw new CliNotReadyError(cli, check.error ?? `CLI health status is '${check.status}'`)
  }
}
