import "server-only"

import { createHash } from "node:crypto"
import path from "node:path"
import { z } from "zod"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { redactSecrets } from "./adapters/claude"
import { DEFAULT_ARTIFACTS_ROOT, writeArtifactAtomic } from "./artifacts"
import { recordAuditLog } from "./audit"
import { recordEvent } from "./events"
import { PushNotApprovedError } from "./git-policy"
import {
  DEPLOY_BINARY_ALLOWLIST,
  DeployBinaryNotAllowedError,
  assertDeployBinaryAllowed,
  runHostCommand,
  type DeployCommandRunner,
} from "./process"
import { InvalidReleaseTransitionError, assertValidReleaseTransition } from "./release-state-machine"
import type { Channel } from "./types"

export { DEPLOY_BINARY_ALLOWLIST }

const Cmd = z.object({ argv: z.array(z.string()).min(1), cwd: z.string().refine((c) => path.isAbsolute(c), "cwd must be an absolute path") })
export const DeployConfigSchema = z.object({
  staging: Cmd.optional(),
  production: Cmd.optional(),
  rollback: Cmd.optional(),
})
export type DeployConfig = z.infer<typeof DeployConfigSchema>
export type DeployTarget = "staging" | "production"

export const DEPLOY_TIMEOUT_MS = 10 * 60_000
const REAP_AFTER_MS = 15 * 60_000

export class ReleaseDigestMismatchError extends Error {
  constructor() {
    super("Release digest does not match the current sha/target/deploy config")
    this.name = "ReleaseDigestMismatchError"
  }
}
export class ReleaseStateError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ReleaseStateError"
  }
}
export class DeployNotConfiguredError extends Error {
  constructor(target: string) {
    super(`Deploy command for '${target}' is not configured`)
    this.name = "DeployNotConfiguredError"
  }
}

export class NotPushedError extends Error {
  constructor() {
    super("Task has no pushed sha to release (push the approved commit first)")
    this.name = "NOT_PUSHED"
  }
}

export interface DeployOptions {
  allowlist?: readonly string[]
  artifactsRoot?: string
  timeoutMs?: number
  /** HEAD sha of a checkout, or null when cwd is not a git checkout. Injectable for tests. */
  headOf?: (cwd: string) => Promise<string | null>
}

async function gitHead(cwd: string): Promise<string | null> {
  try {
    const r = await runHostCommand("git", ["rev-parse", "HEAD"], { cwd })
    return r.exitCode === 0 ? r.stdout.trim().toLowerCase() : null
  } catch {
    return null
  }
}

export function parseDeployConfig(raw: unknown): DeployConfig {
  const r = DeployConfigSchema.safeParse(raw ?? {})
  return r.success ? r.data : {}
}

/** Stable digest of the three commands (fixed key order, so key order in the DB json is irrelevant). */
export function configDigestOf(raw: unknown): string {
  const c = parseDeployConfig(raw)
  const norm = [c.staging, c.production, c.rollback].map((x) => (x ? { argv: x.argv, cwd: x.cwd } : null))
  return createHash("sha256").update(JSON.stringify(norm)).digest("hex")
}

export function releaseDigest(sha: string, target: string, configDigest: string): string {
  return createHash("sha256").update(`${sha}:${target}:${configDigest}`).digest("hex")
}

/** True when the target command exists and its binary may actually run (UI shows "not configured" otherwise). */
export function deployConfigured(raw: unknown, target: DeployTarget, allowlist: readonly string[] = DEPLOY_BINARY_ALLOWLIST) {
  const cmd = parseDeployConfig(raw)[target]
  return Boolean(cmd && allowlist.includes(cmd.argv[0]))
}

function loadRelease(db: PrismaClient, id: string) {
  return db.aiOfficeCloneRelease.findUnique({ where: { id }, include: { task: { include: { project: true } } } })
}

/** Digest the approver must sign right now; the stored configDigest must still match the live config. */
export function currentReleaseDigest(release: { sha: string; target: string; configDigest: string }, rawConfig: unknown) {
  const live = configDigestOf(rawConfig)
  return { live, digest: releaseDigest(release.sha, release.target, live), fresh: live === release.configDigest }
}

/** Sha of the newest successful push of this task (written by pushTaskBranch). */
async function latestPushedSha(db: PrismaClient, taskId: string): Promise<string | null> {
  const ev = await db.aiOfficeCloneEvent.findFirst({ where: { taskId, type: "task.pushed" }, orderBy: { id: "desc" } })
  const sha = (ev?.payload as { sha?: unknown } | null)?.sha
  return typeof sha === "string" ? sha.toLowerCase() : null
}

const latestApproval = (db: PrismaClient, targetId: string, scope: string) =>
  db.aiOfficeCloneApproval.findFirst({ where: { targetId, scope }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] })

export async function createReleaseService(
  input: { taskId: string; target: DeployTarget; actorId: string; idempotencyKey: string },
  client?: PrismaClient
) {
  const db = client ?? prisma
  const sameKey = (r: { taskId: string; target: string }) => {
    if (r.taskId !== input.taskId || r.target !== input.target) {
      throw new ReleaseStateError("Idempotency key was already used for a different release")
    }
  }
  const existing = await db.aiOfficeCloneRelease.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
  if (existing) {
    sameKey(existing)
    return existing
  }

  const task = await db.aiOfficeCloneTask.findUnique({ where: { id: input.taskId }, include: { project: true } })
  if (!task) throw new ReleaseStateError("Task not found")
  if (task.state !== "COMPLETED") throw new ReleaseStateError(`Task must be COMPLETED (current: '${task.state}')`)
  if (!parseDeployConfig(task.project.deployConfig)[input.target]) throw new DeployNotConfiguredError(input.target)

  const pushedSha = await latestPushedSha(db, task.id)
  if (!pushedSha) throw new NotPushedError()

  try {
    return await db.$transaction(async (tx) => {
      const rel = await tx.aiOfficeCloneRelease.create({
        data: {
          taskId: task.id,
          sha: pushedSha,
          target: input.target,
          state: "WAITING_DEPLOY_APPROVAL",
          idempotencyKey: input.idempotencyKey,
          configDigest: configDigestOf(task.project.deployConfig),
          createdBy: input.actorId,
        },
      })
      await recordAuditLog(tx, { actor: input.actorId, action: "release.create", target: rel.id, after: { sha: rel.sha, target: rel.target } })
      await recordEvent(tx, { projectId: task.projectId, taskId: task.id, type: "release.state_changed", payload: { releaseId: rel.id, to: rel.state } })
      return rel
    })
  } catch (err) {
    // Lost a race on the unique idempotency key: return the winner.
    if ((err as { code?: string }).code === "P2002") {
      const again = await db.aiOfficeCloneRelease.findUnique({ where: { idempotencyKey: input.idempotencyKey } })
      if (again) {
        sameKey(again)
        return again
      }
    }
    throw err
  }
}

async function approveScoped(
  scope: "release" | "production",
  input: { releaseId: string; digest: string; actorId: string; channel: Channel },
  client?: PrismaClient
) {
  const db = client ?? prisma
  const release = await loadRelease(db, input.releaseId)
  if (!release) throw new ReleaseStateError("Release not found")
  if (scope === "production" && release.target !== "production") {
    throw new ReleaseStateError("Production approval only applies to production releases")
  }
  if (release.state !== "WAITING_DEPLOY_APPROVAL") {
    throw new ReleaseStateError(`Release is '${release.state}', not waiting for approval`)
  }
  const cur = currentReleaseDigest(release, release.task.project.deployConfig)
  if (!cur.fresh || input.digest.toLowerCase() !== cur.digest) throw new ReleaseDigestMismatchError()
  // A newer push supersedes the release: its sha is no longer the task's head.
  if ((await latestPushedSha(db, release.taskId)) !== release.sha) throw new ReleaseDigestMismatchError()

  return db.$transaction(async (tx) => {
    const approval = await tx.aiOfficeCloneApproval.create({
      data: {
        scope,
        targetId: release.id,
        digest: cur.digest,
        taskIds: [release.taskId],
        actorId: input.actorId,
        channel: input.channel,
        action: "approve",
      },
    })
    await recordAuditLog(tx, { actor: input.actorId, action: `release.approve.${scope}`, target: release.id, after: { digest: cur.digest } })
    await recordEvent(tx, {
      projectId: release.task.projectId,
      taskId: release.taskId,
      type: "approval.recorded",
      payload: { approvalId: approval.id, scope, releaseId: release.id },
    })
    return approval
  })
}

export const approveReleaseService = (input: Parameters<typeof approveScoped>[1], client?: PrismaClient) =>
  approveScoped("release", input, client)
export const approveProductionService = (input: Parameters<typeof approveScoped>[1], client?: PrismaClient) =>
  approveScoped("production", input, client)

interface CommandOutcome {
  result: "succeeded" | "failed" | "unknown"
  detail: string
}

/** Runs one configured command. Config/allowlist problems are definite failures; timeouts and crashes are unknown. */
async function execute(
  cmd: { argv: string[]; cwd: string } | undefined,
  runner: DeployCommandRunner,
  opts: DeployOptions,
  ctx: { sha: string; target: string; checkHead: boolean }
): Promise<CommandOutcome> {
  try {
    if (!cmd) throw new DeployNotConfiguredError("command")
    assertDeployBinaryAllowed(cmd.argv[0], opts.allowlist)
  } catch (e) {
    return { result: "failed", detail: redactSecrets((e as Error).message) }
  }
  try {
    if (ctx.checkHead) {
      const head = await (opts.headOf ?? gitHead)(cmd.cwd)
      if (head && head !== ctx.sha) {
        return { result: "failed", detail: `Checkout HEAD ${head} does not match release sha ${ctx.sha}; deploy not run` }
      }
    }
    const r = await runner(cmd.argv, {
      cwd: cmd.cwd,
      timeoutMs: opts.timeoutMs ?? DEPLOY_TIMEOUT_MS,
      env: { AOC_RELEASE_SHA: ctx.sha, AOC_RELEASE_TARGET: ctx.target },
    })
    const detail = redactSecrets(`exit=${r.exitCode} timedOut=${r.timedOut}\n${r.stdout}\n${r.stderr}${r.error ? `\n${r.error}` : ""}`)
    if (r.timedOut) return { result: "unknown", detail }
    return { result: r.exitCode === 0 ? "succeeded" : "failed", detail }
  } catch (e) {
    return { result: "unknown", detail: redactSecrets((e as Error).message) }
  }
}

async function writeReport(root: string | undefined, rel: string, body: string): Promise<string | null> {
  try {
    return (await writeArtifactAtomic(root ?? DEFAULT_ARTIFACTS_ROOT, rel, body)).path
  } catch {
    return null // the outcome is still recorded in the DB; a missing report must not leave the release stuck
  }
}

export type RunDeploymentResult = "deployed" | "already_deployed" | "not_approved" | "failed"

export async function runDeployment(
  db: PrismaClient,
  releaseId: string,
  runner: DeployCommandRunner,
  opts: DeployOptions = {}
): Promise<RunDeploymentResult> {
  const release = await loadRelease(db, releaseId)
  if (!release) return "not_approved"
  if (release.state === "DEPLOYED" || release.state === "DEPLOYING") return "already_deployed"
  if (release.state !== "WAITING_DEPLOY_APPROVAL") return "not_approved"

  const rawConfig = release.task.project.deployConfig
  const cur = currentReleaseDigest(release, rawConfig)
  if (!cur.fresh) return "not_approved"
  if ((await latestPushedSha(db, release.taskId)) !== release.sha) return "not_approved"
  for (const scope of release.target === "production" ? ["release", "production"] : ["release"]) {
    const a = await latestApproval(db, release.id, scope)
    if (!a || a.action !== "approve" || a.digest !== cur.digest) return "not_approved"
  }

  // Optimistic claim + attempt row in one transaction: only one caller can win.
  const claimed = await db.$transaction(async (tx) => {
    const c = await tx.aiOfficeCloneRelease.updateMany({
      where: { id: release.id, state: "WAITING_DEPLOY_APPROVAL", version: release.version },
      data: { state: "DEPLOYING", version: { increment: 1 } },
    })
    if (c.count === 0) return null
    const last = await tx.aiOfficeCloneDeployment.findFirst({ where: { releaseId: release.id }, orderBy: { attempt: "desc" } })
    const dep = await tx.aiOfficeCloneDeployment.create({
      data: { releaseId: release.id, attempt: (last?.attempt ?? 0) + 1, result: "running" },
    })
    await recordEvent(tx, {
      projectId: release.task.projectId,
      taskId: release.taskId,
      type: "release.state_changed",
      payload: { releaseId: release.id, from: "WAITING_DEPLOY_APPROVAL", to: "DEPLOYING", attempt: dep.attempt },
    })
    return dep
  })
  if (!claimed) return "already_deployed"

  const out = await execute(parseDeployConfig(rawConfig)[release.target as DeployTarget], runner, opts, {
    sha: release.sha,
    target: release.target,
    checkHead: true,
  })
  const reportPath = await writeReport(
    opts.artifactsRoot,
    `releases/${release.id}/attempt-${claimed.attempt}/deployment-report.md`,
    `# Deployment report\n\n- release: ${release.id}\n- sha: ${release.sha}\n- target: ${release.target}\n- attempt: ${claimed.attempt}\n- result: ${out.result}\n\n\`\`\`\n${out.detail}\n\`\`\`\n`
  )

  const next = out.result === "succeeded" ? "DEPLOYED" : "FAILED"
  const finished = await db.$transaction(async (tx) => {
    // Only a still-running row may be finished: a late runner must not overwrite the reaper's `unknown`.
    const c = await tx.aiOfficeCloneDeployment.updateMany({
      where: { id: claimed.id, result: "running" },
      data: { result: out.result, reportPath, endedAt: new Date() },
    })
    if (c.count === 0) return false
    await tx.aiOfficeCloneRelease.updateMany({
      where: { id: release.id, state: "DEPLOYING" },
      data: { state: next, version: { increment: 1 } },
    })
    await recordAuditLog(tx, {
      actor: "system",
      action: "release.deploy",
      target: release.id,
      after: { result: out.result, attempt: claimed.attempt, reportPath },
    })
    await recordEvent(tx, {
      projectId: release.task.projectId,
      taskId: release.taskId,
      type: "release.state_changed",
      payload: { releaseId: release.id, from: "DEPLOYING", to: next },
    })
    return true
  })
  if (!finished) return "failed"
  return out.result === "succeeded" ? "deployed" : "failed"
}

export async function rollbackReleaseService(
  input: { releaseId: string; actorId: string; runner: DeployCommandRunner },
  opts: DeployOptions = {},
  client?: PrismaClient
): Promise<{ state: "ROLLED_BACK" | "FAILED"; reportPath: string | null }> {
  const db = client ?? prisma
  const release = await loadRelease(db, input.releaseId)
  if (!release) throw new ReleaseStateError("Release not found")
  assertValidReleaseTransition(release.state as never, "ROLLING_BACK")
  // Fail before claiming so an unconfigured deploy never moves the release.
  const rollbackCmd = parseDeployConfig(release.task.project.deployConfig).rollback
  if (!rollbackCmd) throw new DeployNotConfiguredError("rollback")
  assertDeployBinaryAllowed(rollbackCmd.argv[0], opts.allowlist)

  // Claim and the `running` rollback row in one transaction, so a crash is visible to the reaper.
  const claimed = await db.$transaction(async (tx) => {
    const c = await tx.aiOfficeCloneRelease.updateMany({
      where: { id: release.id, state: release.state, version: release.version },
      data: { state: "ROLLING_BACK", version: { increment: 1 } },
    })
    if (c.count === 0) return null
    const last = await tx.aiOfficeCloneDeployment.findFirst({ where: { releaseId: release.id }, orderBy: { attempt: "desc" } })
    return tx.aiOfficeCloneDeployment.create({
      data: { releaseId: release.id, attempt: (last?.attempt ?? 0) + 1, kind: "rollback", rollbackRef: release.sha, result: "running" },
    })
  })
  if (!claimed) throw new ReleaseStateError("Release changed concurrently; rollback not started")

  const out = await execute(rollbackCmd, input.runner, opts, { sha: release.sha, target: release.target, checkHead: false })
  const reportPath = await writeReport(
    opts.artifactsRoot,
    `releases/${release.id}/attempt-${claimed.attempt}/rollback-report.md`,
    `# Rollback report\n\n- release: ${release.id}\n- sha: ${release.sha}\n- target: ${release.target}\n- result: ${out.result}\n\n\`\`\`\n${out.detail}\n\`\`\`\n`
  )
  const state = out.result === "succeeded" ? "ROLLED_BACK" : "FAILED"
  const finished = await db.$transaction(async (tx) => {
    const c = await tx.aiOfficeCloneDeployment.updateMany({
      where: { id: claimed.id, result: "running" },
      data: { result: out.result, reportPath, endedAt: new Date() },
    })
    if (c.count === 0) return false // the reaper already marked it unknown / FAILED
    await tx.aiOfficeCloneRelease.updateMany({
      where: { id: release.id, state: "ROLLING_BACK" },
      data: { state, version: { increment: 1 } },
    })
    await recordAuditLog(tx, {
      actor: input.actorId,
      action: "release.rollback",
      target: release.id,
      before: { state: release.state },
      after: { state, result: out.result, reportPath },
    })
    await recordEvent(tx, {
      projectId: release.task.projectId,
      taskId: release.taskId,
      type: "release.state_changed",
      payload: { releaseId: release.id, from: "ROLLING_BACK", to: state },
    })
    return true
  })
  return { state: finished ? state : "FAILED", reportPath }
}

/** Executes every release that is waiting for deployment; unapproved ones return cheaply as not_approved. */
export async function runApprovedReleases(db: PrismaClient, runner: DeployCommandRunner, opts: DeployOptions = {}) {
  const waiting = await db.aiOfficeCloneRelease.findMany({ where: { state: "WAITING_DEPLOY_APPROVAL" }, select: { id: true }, take: 20 })
  for (const r of waiting) await runDeployment(db, r.id, runner, opts)
}

/** Maps release-domain errors to a coded API response (409 for expected refusals). */
export function releaseErrorResponse(err: unknown): Response {
  const expected =
    err instanceof ReleaseDigestMismatchError ||
    err instanceof ReleaseStateError ||
    err instanceof DeployNotConfiguredError ||
    err instanceof DeployBinaryNotAllowedError ||
    err instanceof InvalidReleaseTransitionError ||
    err instanceof PushNotApprovedError ||
    err instanceof NotPushedError
  if (!expected) return Response.json({ ok: false, error: "Release operation failed", code: "RELEASE_ERROR" }, { status: 500 })
  const e = err as Error
  return Response.json({ ok: false, error: e.message, code: e.name }, { status: 409 })
}

/** Stale `running` deployments become `unknown` and the release FAILED. Never retries: a human decides. */
export async function reapStaleDeployments(
  db: PrismaClient,
  opts: { timeoutMs?: number; now?: Date } = {}
): Promise<string[]> {
  const cutoff = new Date((opts.now ?? new Date()).getTime() - (opts.timeoutMs ?? REAP_AFTER_MS))
  const stale = await db.aiOfficeCloneDeployment.findMany({
    where: { result: "running", startedAt: { lt: cutoff } },
    include: { release: { include: { task: true } } },
  })
  const reaped: string[] = []
  for (const dep of stale) {
    const done = await db.$transaction(async (tx) => {
      const c = await tx.aiOfficeCloneDeployment.updateMany({
        where: { id: dep.id, result: "running" },
        data: { result: "unknown", endedAt: new Date() },
      })
      if (c.count === 0) return false
      await tx.aiOfficeCloneRelease.updateMany({
        where: { id: dep.releaseId, state: { in: ["DEPLOYING", "ROLLING_BACK"] } },
        data: { state: "FAILED", version: { increment: 1 } },
      })
      await recordAuditLog(tx, { actor: "system", action: "release.deploy.unknown", target: dep.releaseId, after: { deploymentId: dep.id } })
      await recordEvent(tx, {
        projectId: dep.release.task.projectId,
        taskId: dep.release.taskId,
        type: "release.state_changed",
        payload: { releaseId: dep.releaseId, to: "FAILED", result: "unknown", kind: dep.kind },
      })
      return true
    })
    if (done) reaped.push(dep.id)
  }
  return reaped
}
