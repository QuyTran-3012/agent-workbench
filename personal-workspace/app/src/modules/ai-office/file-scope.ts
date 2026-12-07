import { createHash } from "node:crypto"
import path from "node:path"
import { classifyChanges, type IgnoreHit, type HeldFile } from "./ignore-check"
import type { HostCommandRunner } from "./process"

export type ScopeMode = "off" | "shadow" | "on"
export const resolveScopeMode = (value = process.env.AI_OFFICE_SCOPE_MODE): ScopeMode =>
  value === "on" || value === "shadow" ? value : "off"

/** Persisted with the run; changing the environment never upgrades an active legacy run. */
export interface FileScopePolicy {
  schemaVersion: 1
  mode: ScopeMode
  legacy: boolean
  projectId: string
  taskId: string
  baseCommit?: string
  /** Startup persisted the mode/grants; setup still needs to freeze the git base. */
  baseCommitPending?: boolean
  allowedFiles: string[]
  digest: string
}

/** Reject absolute/traversing paths before normalizing separators and dot segments. */
export function normalizeScopePath(raw: string): string | null {
  const value = raw.replace(/\\/g, "/")
  if (!value || value.includes("\0") || value.startsWith("/") || /^[A-Za-z]:/.test(value) || value.split("/").includes("..")) return null
  const normalized = path.posix.normalize(value).replace(/^\.\//, "")
  return normalized === "." ? null : normalized
}

export function projectScopePrefix(raw: string): string {
  if (!raw || raw === "." || raw === "./") return ""
  const normalized = normalizeScopePath(raw)
  if (!normalized) throw new Error("Invalid project scope directory")
  return normalized.replace(/\/+$/, "")
}

export function scopeDigest(projectId: string, taskId: string, allowedFiles: string[]): string {
  return createHash("sha256").update(JSON.stringify([projectId, taskId,
    [...new Set(allowedFiles.map(normalizeScopePath).filter((p): p is string => p !== null))].sort(),
  ])).digest("hex")
}

export function isAllowedFile(file: string, allowedFiles: string[], projectDir = ""): boolean {
  const prefix = projectScopePrefix(projectDir)
  return allowedFiles.some((raw) => {
    const allowed = normalizeScopePath(raw)
    if (!allowed) return false
    const repoPath = prefix && allowed !== prefix && !allowed.startsWith(`${prefix}/`) ? `${prefix}/${allowed}` : allowed
    return file === repoPath || (repoPath.endsWith("/") && file.startsWith(repoPath))
  })
}

export class OutsideProjectError extends Error {
  constructor(public readonly files: string[]) {
    super(`Changes outside project folder: ${files.slice(0, 10).join(", ")}`)
    this.name = "OutsideProjectError"
  }
}
export class OutsidePlanError extends Error {
  constructor(public readonly files: string[], empty = false) {
    super(empty ? "Empty allowedFiles scope for new enforced run" : `Changes outside approved plan: ${files.slice(0, 10).join(", ")}`)
    this.name = "OutsidePlanError"
  }
}

export interface FileScopeOptions {
  worktreePath: string
  projectDir: string
  generated: string[]
  dependencyBranches?: string[]
  allowedFiles?: string[]
  baseBranch?: string
  baseCommit?: string
  scopeMode?: ScopeMode
  legacyScope?: boolean
  run: HostCommandRunner
}
export interface FileScopeReport {
  baseCommit: string
  error?: string
  files: string[]
  ownFiles: string[]
  pendingFiles: string[]
  outsideProject: string[]
  outsidePlan: string[]
  deleted: string[]
  ignored: IgnoreHit[]
  held: HeldFile[]
  stagedFiles: string[]
  /** Includes deleted rename sources (git --no-renames); Added files are deliberately absent. */
  protectedCandidates: string[]
  /** In-project files that did not exist at base (added or untracked); checked against protected globs separately. */
  addedFiles?: string[]
  mode: ScopeMode
  enforcement: "strict" | "legacy-report-only" | "report-only"
}

/** Read-only, actual net diff including staged/deleted/untracked files and agent commits since base. */
export async function inspectFileScope(opts: FileScopeOptions): Promise<FileScopeReport> {
  const git = async (args: string[]) => {
    const r = await opts.run("git", args, { cwd: opts.worktreePath })
    if (r.exitCode !== 0) throw new Error(`git ${args[0]} failed: ${r.stderr.trim() || r.error || r.exitCode}`)
    return r.stdout
  }
  const strict = opts.scopeMode === "on" && !opts.legacyScope
  const prefix = projectScopePrefix(opts.projectDir)
  const from = opts.baseCommit ?? (opts.baseBranch ? (await git(["merge-base", "HEAD", opts.baseBranch])).trim() : "HEAD")
  if (opts.scopeMode === "on" && !opts.legacyScope && !/^[a-f0-9]{40,64}$/.test(from)) throw new Error("Missing immutable base commit for enforced scope")
  const raw = (await git(["diff", "--name-status", "-z", "--no-renames", from, "--"])).split("\0")
  const changes = new Map<string, string>()
  for (let i = 0; i + 1 < raw.length; i += 2) if (raw[i]) changes.set(raw[i + 1], raw[i])
  const stagedRaw = (await git(["diff", "--cached", "--name-status", "-z", "--no-renames", from, "--"])).split("\0")
  const stagedChanges = new Map<string, string>()
  for (let i = 0; i + 1 < stagedRaw.length; i += 2) if (stagedRaw[i]) stagedChanges.set(stagedRaw[i + 1], stagedRaw[i])
  // HEAD and index provenance survive a restored working tree (including ignored output).
  const committedRaw = strict ? (await git(["diff", "--name-status", "-z", "--no-renames", from, "HEAD", "--"])).split("\0") : []
  const committedChanges = new Map<string, string>()
  for (let i = 0; i + 1 < committedRaw.length; i += 2) if (committedRaw[i]) committedChanges.set(committedRaw[i + 1], committedRaw[i])
  const durable = new Set([...committedChanges.keys(), ...stagedChanges.keys()])
  const untracked = (await git(["ls-files", "--others", "--exclude-standard", "-z"])).split("\0").filter(Boolean)
  const pendingFiles = from === "HEAD" ? [...new Set([...changes.keys(), ...stagedChanges.keys(), ...untracked])]
    : [...new Set([
      ...(await git(["diff", "--name-only", "-z", "--no-renames", "HEAD", "--"])).split("\0"),
      ...(await git(["diff", "--cached", "--name-only", "-z", "--no-renames", "HEAD", "--"])).split("\0"),
      ...untracked,
    ].filter(Boolean))]
  const files = [...new Set([...changes.keys(), ...stagedChanges.keys(), ...committedChanges.keys(), ...untracked])].sort()
  let ownFiles = files
  for (const branch of opts.dependencyBranches ?? []) {
    const ref = `refs/heads/${branch}`
    const ancestor = await opts.run("git", ["merge-base", "--is-ancestor", ref, "HEAD"], { cwd: opts.worktreePath })
    if (ancestor.exitCode !== 0) throw new Error(`Prerequisite is not merged: ${branch}`)
    const diff = new Set([
      ...(await git(["diff", "--name-only", "-z", "--no-renames", ref, "--"])).split("\0"),
      ...(await git(["diff", "--cached", "--name-only", "-z", "--no-renames", ref, "--"])).split("\0"),
      ...(strict ? (await git(["diff", "--name-only", "-z", "--no-renames", ref, "HEAD", "--"])).split("\0") : []),
    ])
    ownFiles = ownFiles.filter((file) => untracked.includes(file) || diff.has(file))
  }
  const protectedFiles = ownFiles
  // Only known root runner caches are exempt outside the project. Other projects' outputs remain violations.
  const inProject = (file: string) => !prefix || file.startsWith(`${prefix}/`)
  const rootCache = (file: string) => !inProject(file) && /^(node_modules\/|\.vite\/|\.vitest-cache\/)/.test(file)
    && (!strict || !durable.has(file))
  ownFiles = ownFiles.filter((file) => !rootCache(file))
  const projectFiles = ownFiles.filter(inProject)
  const relative = (file: string) => prefix ? file.slice(prefix.length + 1) : file
  const { ignore, hold } = await classifyChanges({
    projectPath: prefix ? path.join(opts.worktreePath, prefix) : opts.worktreePath,
    files: projectFiles.map(relative),
    generated: opts.generated.map(normalizeScopePath).filter((file): file is string => file !== null)
      .map((file) => prefix && file.startsWith(`${prefix}/`) ? relative(file) : file),
  })
  const cache = (file: string) => /(^|\/)(\.vite|\.vitest-cache)\//.test(relative(file))
  for (const file of strict ? projectFiles.filter(cache) : []) {
    if (!ignore.some((hit) => hit.file === relative(file))) ignore.push({ file: relative(file), layer: 1, pattern: relative(file).includes(".vitest-cache/") ? ".vitest-cache/" : ".vite/" })
  }
  // Generated markers and ignore patterns cannot authorize agent commits or index changes.
  const effectiveIgnore = strict ? ignore.filter((hit) => !durable.has(prefix ? `${prefix}/${hit.file}` : hit.file)) : ignore
  const ignored = new Set(effectiveIgnore.map((hit) => prefix ? `${prefix}/${hit.file}` : hit.file))
  const mode = opts.scopeMode ?? "off"
  const protectedCandidates = protectedFiles.filter(inProject).filter((file) => (changes.has(file) && changes.get(file) !== "A") || (stagedChanges.has(file) && stagedChanges.get(file) !== "A") || (committedChanges.has(file) && committedChanges.get(file) !== "A"))
  return {
    baseCommit: from, files, ownFiles, pendingFiles,
    // Prerequisites exempt plan scope only; keep all outside-project paths in the report.
    outsideProject: files.filter((file) => !inProject(file) && !rootCache(file)),
    outsidePlan: !strict && !opts.allowedFiles?.length ? [] : projectFiles.filter((file) => !ignored.has(file) &&
      !isAllowedFile(file, opts.allowedFiles ?? [], prefix)),
    deleted: ownFiles.filter((file) => changes.get(file) === "D"), ignored: effectiveIgnore, held: hold,
    stagedFiles: [...stagedChanges.keys()],
    protectedCandidates,
    addedFiles: protectedFiles.filter(inProject).filter((file) => !protectedCandidates.includes(file)),
    mode, enforcement: opts.legacyScope ? "legacy-report-only" : mode === "on" ? "strict" : "report-only",
  }
}

export function assertFileScope(report: FileScopeReport, allowedFiles: string[] = []) {
  if (report.enforcement === "strict") {
    if (report.outsideProject.length) throw new OutsideProjectError(report.outsideProject)
    if (!allowedFiles.some((file) => normalizeScopePath(file))) throw new OutsidePlanError([], true)
    if (report.outsidePlan.length) throw new OutsidePlanError(report.outsidePlan)
  }
}
