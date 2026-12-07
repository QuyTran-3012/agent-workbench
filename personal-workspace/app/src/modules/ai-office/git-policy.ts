import "server-only"

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { recordAuditLog } from "./audit"
import { recordEvent } from "./events"
import {
  applyIgnore,
  classifyChanges,
  listTrackedIgnorable,
  type HeldFile,
  type IgnoreHit,
} from "./ignore-check"
import type { HostCommandRunner } from "./process"
import type { Channel } from "./types"
import { RUNTIME_BRANCH_PREFIX } from "./worktrees"
import { assertFileScope, inspectFileScope, isAllowedFile, normalizeScopePath, projectScopePrefix, OutsidePlanError, type FileScopeOptions, type FileScopeReport } from "./file-scope"
export { OutsideProjectError } from "./file-scope"

export class ProtectedBranchError extends Error {
  constructor(branch: string) {
    super(`Refusing to commit on protected branch '${branch}'`)
    this.name = "ProtectedBranchError"
  }
}

export class NonRuntimeBranchError extends Error {
  constructor(branch: string) {
    super(`Refusing to commit on '${branch}': not a runtime branch (${RUNTIME_BRANCH_PREFIX}*)`)
    this.name = "NonRuntimeBranchError"
  }
}

/** Reviewed project memory: only a human applies a reviewed patch here, never an agent, not even through allowedFiles. */
const MEMORY_PATH = "ai-office/memory/**"

export const PROTECTED_PATHS = [
  "AGENTS.md", "CLAUDE.md", "**/AGENTS.md", "**/CLAUDE.md", "**/vitest.config.*",
  "**/vite.config.*", "**/jest.config.*", "**/.npmrc", "**/vitest.workspace.*", "**/playwright.config.*", "**/eslint.config.*", "**/.eslintrc*",
  "**/tsconfig*.json", ".github/**", "ai-office/config/rules/**", MEMORY_PATH,
] as const

/** Small POSIX glob matcher for this fixed catalogue; wildcards include dot directories. */
function matchesProtectedPath(file: string, glob: string): boolean {
  const expression = glob.split("/").map((segment, index, parts) => {
    if (segment === "**") return index === parts.length - 1 ? ".*" : "(?:[^/]+/)*"
    return segment.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")
      + (index === parts.length - 1 ? "" : "/")
  }).join("")
  return new RegExp(`^${expression}$`).test(file)
}

export class ProtectedPathsError extends Error {
  constructor(public readonly files: string[]) {
    super(`Refusing changes to protected paths: ${files.join(", ")}`)
    this.name = "ProtectedPathsError"
  }
}

const canonicalScripts = (text: string) => {
  const scripts = JSON.parse(text).scripts ?? {}
  const sort = (value: unknown): unknown => Array.isArray(value) ? value.map(sort)
    : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, sort(v)])) : value
  return JSON.stringify(sort(scripts))
}

/** Protected files cannot be laundered through allowedFiles, generated markers or agent commits. */
export async function checkTaskFileScope(opts: FileScopeOptions): Promise<FileScopeReport> {
  try { return await inspectTaskFileScope(opts) }
  catch (error) {
    if (error instanceof ProtectedPathsError || (opts.scopeMode === "on" && !opts.legacyScope)) throw error
    const reason = error instanceof Error ? error.message : String(error)
    console.warn("File scope report failed:", reason)
    return { baseCommit: opts.baseCommit ?? "HEAD", error: reason, files: [], ownFiles: [], pendingFiles: [],
      outsideProject: [], outsidePlan: [], deleted: [], ignored: [], held: [], stagedFiles: [], protectedCandidates: [],
      mode: opts.scopeMode ?? "off", enforcement: opts.legacyScope ? "legacy-report-only" : "report-only" }
  }
}

async function inspectTaskFileScope(opts: FileScopeOptions): Promise<FileScopeReport> {
  const report = await inspectFileScope(opts)
  const prefix = projectScopePrefix(opts.projectDir)
  const protectedFiles: string[] = []
  for (const file of report.protectedCandidates) {
    const relative = prefix ? file.slice(prefix.length + 1) : file
    if (PROTECTED_PATHS.some((glob) => matchesProtectedPath(relative, glob))) {
      protectedFiles.push(file)
    } else if (path.posix.basename(file) === "package.json") {
      const previous = await opts.run("git", ["show", `HEAD:${file}`], { cwd: opts.worktreePath })
      const baseline = report.baseCommit === "HEAD" ? previous : await opts.run("git", ["show", `${report.baseCommit}:${file}`], { cwd: opts.worktreePath })
      try {
        if (baseline.exitCode !== 0) throw new Error("Cannot read original package scripts")
        const working = canonicalScripts(fs.readFileSync(path.join(opts.worktreePath, file), "utf8"))
        if (report.stagedFiles.includes(file)) {
          const staged = await opts.run("git", ["show", `:${file}`], { cwd: opts.worktreePath })
          if (staged.exitCode !== 0 || (previous.exitCode === 0 && canonicalScripts(staged.stdout) !== canonicalScripts(previous.stdout))) protectedFiles.push(file)
        }
        if ((previous.exitCode === 0 && working !== canonicalScripts(previous.stdout)) ||
            (baseline.exitCode === 0 && working !== canonicalScripts(baseline.stdout))) protectedFiles.push(file)
      } catch {
        // Deletion or malformed manifests cannot prove that scripts stayed unchanged.
        protectedFiles.push(file)
      }
    }
  }
  // A new protected file (fresh .npmrc, nested AGENTS.md, workflow, test config) needs an exact allowedFiles entry
  // or a scaffold marker; directory grants are not enough. New memory files are never allowed.
  const exact = new Set((opts.allowedFiles ?? []).map(normalizeScopePath).filter((file): file is string => !!file && !file.endsWith("/"))
    .map((file) => prefix && !file.startsWith(`${prefix}/`) ? `${prefix}/${file}` : file))
  const generated = new Set(opts.generated.map(normalizeScopePath).filter((file): file is string => !!file)
    .map((file) => prefix && !file.startsWith(`${prefix}/`) ? `${prefix}/${file}` : file))
  for (const file of report.addedFiles ?? []) {
    const relative = prefix ? file.slice(prefix.length + 1) : file
    if (matchesProtectedPath(relative, MEMORY_PATH)) protectedFiles.push(file)
    else if (PROTECTED_PATHS.some((glob) => matchesProtectedPath(relative, glob)) && !exact.has(file) && !generated.has(file)) protectedFiles.push(file)
  }
  if (protectedFiles.length) throw new ProtectedPathsError([...new Set(protectedFiles)])
  assertFileScope(report, opts.allowedFiles)
  return report
}

export function assertRuntimeBranch(branch: string, protectedBranches: string[]): void {
  if (protectedBranches.includes(branch)) throw new ProtectedBranchError(branch)
  if (!branch.startsWith(RUNTIME_BRANCH_PREFIX) || branch.length === RUNTIME_BRANCH_PREFIX.length)
    throw new NonRuntimeBranchError(branch)
}

export interface CommitTaskReport {
  ignored: IgnoreHit[]
  held: HeldFile[]
  outsidePlan: string[]
  deleted: string[]
  scope?: { mode: FileScopeReport["mode"]; enforcement: FileScopeReport["enforcement"] }
}

/** Backend-only commit in a task worktree. The message goes through a file (-F), never argv. */
export async function commitTaskBranch(opts: FileScopeOptions & {
  branch: string
  message: string
  protectedBranches: string[]
}): Promise<{ sha: string; report: CommitTaskReport }> {
  const { worktreePath: cwd, run } = opts
  assertRuntimeBranch(opts.branch, opts.protectedBranches)

  const git = async (args: string[]) => {
    const r = await run("git", args, { cwd })
    if (r.exitCode !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr.trim() || r.error || r.exitCode}`)
    return args.includes("-z") ? r.stdout : r.stdout.trim()
  }

  // Check the real branch of the worktree, not what the caller claims.
  const current = await git(["rev-parse", "--abbrev-ref", "HEAD"])
  if (current !== opts.branch) throw new Error(`Worktree is on '${current}', expected '${opts.branch}'`)
  assertRuntimeBranch(current, opts.protectedBranches)

  const prefix = projectScopePrefix(opts.projectDir)
  const normalizedProjectDir = prefix ? `${prefix}/` : ""
  const projectPath = normalizedProjectDir
    ? path.join(cwd, normalizedProjectDir.slice(0, -1))
    : cwd

  // Check before any index/ignore mutation, then re-check the staged paths before commit.
  const scope = await checkTaskFileScope(opts)
  const { deleted, outsidePlan } = scope
  let ignore = scope.ignored
  let hold = scope.held
  if (scope.enforcement !== "strict") {
    const trackedIgnorable = await listTrackedIgnorable(projectPath, run)
    const candidates = [...new Set([...scope.files.filter((file) => !normalizedProjectDir || file.startsWith(normalizedProjectDir))
      .map((file) => normalizedProjectDir ? file.slice(normalizedProjectDir.length) : file), ...trackedIgnorable])]
    const classified = await classifyChanges({ projectPath, files: candidates, generated: opts.generated })
    ignore = classified.ignore
    hold = classified.hold
    await applyIgnore({ projectPath, hits: ignore, run })
    await git(["add", "-A", "--", normalizedProjectDir || ".", ...hold.map((item) => `:(exclude)${normalizedProjectDir}${item.file}`)])
  } else {
    // Strict runs never add .gitignore or stage generated/cache/prerequisite files as a side effect.
    const ignored = new Set(ignore.map((item) => `${normalizedProjectDir}${item.file}`))
    const held = new Set(hold.map((item) => `${normalizedProjectDir}${item.file}`))
    const permitted = scope.ownFiles.filter((file) => scope.pendingFiles.includes(file) && !ignored.has(file) && !held.has(file) && isAllowedFile(file, opts.allowedFiles ?? [], opts.projectDir))
    if (permitted.length) await git(["add", "-A", "--", ...permitted.map((file) => `:(literal)${file}`)])
    const stagedFiles = (await git(["diff", "--cached", "--name-only", "-z", "--no-renames"])).split("\0").filter(Boolean)
    const outside = stagedFiles.filter((file) => !isAllowedFile(file, opts.allowedFiles ?? [], opts.projectDir))
    if (outside.length) throw new OutsidePlanError(outside)
  }

  // Nothing staged (e.g. redelivery after a crash post-commit): report the existing HEAD.
  const staged = await run("git", ["diff", "--cached", "--quiet"], { cwd })
  if (staged.exitCode !== 0 && staged.exitCode !== 1) throw new Error(`git diff --cached failed: ${staged.stderr || staged.error || staged.exitCode}`)
  if (staged.exitCode === 1) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-commit-"))
    try {
      const file = path.join(dir, "message.txt")
      fs.writeFileSync(file, opts.message)
      await git(["commit", "-F", file])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
  return {
    sha: await git(["rev-parse", "HEAD"]),
    report: { ignored: ignore, held: hold, outsidePlan: opts.allowedFiles?.length || scope.enforcement === "strict" ? outsidePlan : [], deleted, scope: { mode: scope.mode, enforcement: scope.enforcement } },
  }
}

export class PushNotApprovedError extends Error {
  constructor(message = "Push is not approved for the current HEAD sha") {
    super(message)
    this.name = "PushNotApprovedError"
  }
}

const SHA_REGEX = /^[a-f0-9]{40}$/i
// A configured remote name only: no URLs, paths or option-like values.
const REMOTE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/** Records a push approval whose digest is the exact commit sha to push. */
export async function approvePushService(
  input: { taskId: string; sha: string; actorId: string; channel: Channel },
  client?: PrismaClient
) {
  if (!SHA_REGEX.test(input.sha)) throw new Error("sha must be a 40-character git sha")
  const db = client ?? prisma
  return db.$transaction(async (tx) => {
    const task = await tx.aiOfficeTask.findUniqueOrThrow({ where: { id: input.taskId } })
    if (task.state !== "COMPLETED") throw new Error(`Task must be COMPLETED to approve a push (current: '${task.state}')`)
    const approval = await tx.aiOfficeApproval.create({
      data: {
        scope: "push",
        targetId: task.id,
        digest: input.sha.toLowerCase(),
        taskIds: [task.id],
        actorId: input.actorId,
        channel: input.channel,
        action: "approve",
      },
    })
    await recordAuditLog(tx, { actor: input.actorId, action: "push.approve", target: task.id, after: { sha: input.sha } })
    await recordEvent(tx, {
      projectId: task.projectId,
      taskId: task.id,
      type: "approval.recorded",
      payload: { approvalId: approval.id, scope: "push", digest: input.sha },
    })
    return approval
  })
}

/**
 * Pushes a task branch to its same-named remote branch. Never forces, never touches protected
 * branches, and only pushes the sha that was approved.
 */
export async function pushTaskBranch(opts: {
  db: PrismaClient
  taskId: string
  remote: string
  run: HostCommandRunner
}): Promise<{ sha: string }> {
  if (!REMOTE_NAME.test(opts.remote)) throw new Error("Invalid push remote")
  const task = await opts.db.aiOfficeTask.findUnique({
    where: { id: opts.taskId },
    include: { project: { select: { protectedBranches: true } } },
  })
  if (!task?.branch || !task.worktreePath) throw new Error("Task has no branch/worktree to push")
  if (task.state !== "COMPLETED") throw new Error(`Task must be COMPLETED to push (current: '${task.state}')`)
  const active = await opts.db.aiOfficeAgentRun.count({
    where: { taskRun: { taskId: task.id }, status: { in: ["running", "queued"] } },
  })
  if (active > 0) throw new Error("Task still has an active agent run; refusing to push")
  const protectedBranches = (task.project.protectedBranches as string[]) ?? []
  assertRuntimeBranch(task.branch, protectedBranches)

  const cwd = task.worktreePath
  const git = async (args: string[]) => {
    const r = await opts.run("git", args, { cwd })
    if (r.exitCode !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr.trim() || r.error || r.exitCode}`)
    return r.stdout.trim()
  }
  const current = await git(["rev-parse", "--abbrev-ref", "HEAD"])
  if (current !== task.branch) throw new Error(`Worktree is on '${current}', expected '${task.branch}'`)
  assertRuntimeBranch(current, protectedBranches)

  const sha = (await git(["rev-parse", "HEAD"])).toLowerCase()
  const latest = await opts.db.aiOfficeApproval.findFirst({
    where: { targetId: task.id, scope: "push" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  })
  if (!latest || latest.action !== "approve" || latest.digest.toLowerCase() !== sha) throw new PushNotApprovedError()

  const refspec = `refs/heads/${task.branch}:refs/heads/${task.branch}`
  await git(["push", opts.remote, refspec])

  // The branch may have moved between the sha check and the push (refspec is plan-mandated): verify what the remote now holds.
  const remoteSha = (await git(["ls-remote", opts.remote, `refs/heads/${task.branch}`])).split(/\s+/)[0]?.toLowerCase()
  if (remoteSha !== sha) {
    await opts.db.$transaction((tx) =>
      recordAuditLog(tx, { actor: "system", action: "push.mismatch", target: task.id, after: { branch: task.branch, approved: sha, remote: remoteSha ?? null } })
    )
    throw new Error("Remote branch does not match the approved sha after push")
  }
  await opts.db.$transaction(async (tx) => {
    await recordAuditLog(tx, { actor: "system", action: "task.push", target: task.id, after: { branch: task.branch, sha } })
    await recordEvent(tx, { projectId: task.projectId, taskId: task.id, type: "task.pushed", payload: { branch: task.branch, sha } })
  })
  return { sha }
}
