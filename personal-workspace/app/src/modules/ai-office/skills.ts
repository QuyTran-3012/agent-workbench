import { createHash } from "node:crypto"
import fs from "node:fs"
import fsp from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { parse as parseYaml } from "yaml"
import { z } from "zod"
import type { PrismaClient } from "@/generated/prisma/client"
import { redactSecrets } from "./adapters/claude"
import agyCaps from "./adapters/fixtures/agy-capabilities.json"
import claudeCaps from "./adapters/fixtures/claude-capabilities.json"
import codexCaps from "./adapters/fixtures/codex-capabilities.json"
import { recordAuditLog } from "./audit"

export type ValidCli = "claude" | "agy" | "codex"
const CLIS = ["claude", "agy", "codex"] as const

const Sha = z.string().regex(/^[a-f0-9]{64}$/)
const ImplementationSchema = z
  .object({
    cli: z.enum(CLIS),
    kind: z.enum(["repo-skill", "claude-plugin"]),
    path: z.string().min(1),
    sha256: Sha,
  })
  .strict()
const EntrySchema = z
  .object({
    id: z.string().min(1),
    version: z.string().min(1),
    description: z.string(),
    descriptionVi: z.string().optional(),
    appliesTo: z.enum(["ui", "backend"]).optional(),
    implementations: z.array(ImplementationSchema).min(1),
    inputs: z.array(z.string()).default([]),
    outputs: z.array(z.string()).default([]),
    dependencies: z.array(z.string()).default([]),
    permissions: z.object({ fs: z.string().optional(), network: z.boolean().optional() }).strict().default({}),
  })
  .strict()
const RegistrySchema = z.object({ skills: z.array(EntrySchema) }).strict()

export type SkillRegistryEntry = z.infer<typeof EntrySchema>
type Implementation = z.infer<typeof ImplementationSchema>

export type SkillIssueCode =
  | "missing"
  | "hash_mismatch"
  | "path_outside_root"
  | "cli_incompatible"
  | "plugin_requires_claude"
  | "dependency_missing"
export interface SkillIssue {
  skill: string
  code: SkillIssueCode
  detail?: string
}
export interface ResolvedSkill {
  id: string
  version: string
  cli: ValidCli
  kind: Implementation["kind"]
  path: string
  sha256: string
}

/** Loads and validates the registry; malformed YAML or unknown keys throw (fail-closed). */
export async function loadSkillRegistry(file: string, _repoRoot: string): Promise<SkillRegistryEntry[]> {
  void _repoRoot // paths are resolved against repoRoot at validation time, never trusted here
  return RegistrySchema.parse(parseYaml(await fsp.readFile(file, "utf-8"))).skills
}

// Containers have no ~/.claude: CLAUDE_PLUGINS_DIR points at a read-only mount of the host plugin directory.
const DEFAULT_PLUGIN_ROOT = () =>
  process.env.CLAUDE_PLUGINS_DIR || path.join(os.homedir(), ".claude", "plugins")

/** Finds `rel` by walking up from the working directory (app/ -> personal-workspace/). */
export function resolveConfigPath(rel: string): string {
  let dir = process.cwd()
  for (let i = 0; i < 5; i++) {
    const p = path.join(dir, "ai-office", "config", rel)
    if (fs.existsSync(p)) return p
    dir = path.dirname(dir)
  }
  throw new Error(`AI Office config not found: ${rel}`)
}

export async function loadDefaultSkillRegistry() {
  const file = resolveConfigPath("skills/registry.yaml")
  // registry.yaml -> skills -> config -> ai-office -> personal-workspace -> repo root
  const repoRoot = path.resolve(path.dirname(file), "../../../..")
  return { registry: await loadSkillRegistry(file, repoRoot), repoRoot, pluginRoot: DEFAULT_PLUGIN_ROOT() }
}

const inside = (root: string, target: string) => {
  const rel = path.relative(root, target)
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)
}

const issue = (skill: string, code: SkillIssueCode, detail?: string): SkillIssue => ({
  skill,
  code,
  ...(detail ? { detail: redactSecrets(detail).slice(0, 300) } : {}),
})

/** Checks one implementation file: stays inside root (also through symlinks) and matches its sha256. */
async function checkImplementation(
  id: string,
  impl: Implementation,
  roots: { repoRoot: string; pluginRoot: string }
): Promise<SkillIssue | null> {
  const root = impl.kind === "claude-plugin" ? roots.pluginRoot : roots.repoRoot
  const target = path.resolve(root, impl.path)
  if (!inside(root, target)) return issue(id, "path_outside_root", impl.path)
  let real: string
  try {
    real = await fsp.realpath(target)
    if (!inside(await fsp.realpath(root), real)) return issue(id, "path_outside_root", impl.path)
  } catch {
    return issue(id, "missing", `file not found: ${impl.path}`)
  }
  // Hash with LF line endings so a CRLF checkout (git autocrlf on Windows) matches the registry.
  const content = (await fsp.readFile(real)).toString("latin1").replace(/\r\n/g, "\n")
  const actual = createHash("sha256").update(content, "latin1").digest("hex")
  return actual === impl.sha256 ? null : issue(id, "hash_mismatch", impl.path)
}

export async function validateStageSkills(input: {
  skills: string[]
  cli: ValidCli
  registry: SkillRegistryEntry[]
  repoRoot: string
  pluginRoot?: string
}): Promise<{ ok: true; resolved: ResolvedSkill[] } | { ok: false; issues: SkillIssue[] }> {
  const roots = { repoRoot: input.repoRoot, pluginRoot: input.pluginRoot ?? DEFAULT_PLUGIN_ROOT() }
  const byId = new Map(input.registry.map((e) => [e.id, e]))
  const seen = new Set<string>()
  const issues: SkillIssue[] = []
  const resolved: ResolvedSkill[] = []

  async function visit(id: string, requiredBy?: string) {
    if (seen.has(id)) return
    seen.add(id)
    const entry = byId.get(id)
    if (!entry) return void issues.push(issue(id, requiredBy ? "dependency_missing" : "missing", requiredBy && `required by ${requiredBy}`))
    const impl = entry.implementations.find((i) => i.cli === input.cli)
    if (!impl) {
      const pluginOnly = entry.implementations.some((i) => i.kind === "claude-plugin")
      return void issues.push(issue(id, pluginOnly ? "plugin_requires_claude" : "cli_incompatible", `cli ${input.cli}`))
    }
    if (impl.kind === "claude-plugin" && input.cli !== "claude") return void issues.push(issue(id, "plugin_requires_claude"))
    const bad = await checkImplementation(id, impl, roots)
    if (bad) issues.push(bad)
    else
      resolved.push({
        id,
        version: entry.version,
        cli: input.cli,
        kind: impl.kind,
        path: path.resolve(impl.kind === "claude-plugin" ? roots.pluginRoot : roots.repoRoot, impl.path),
        sha256: impl.sha256,
      })
    for (const dep of entry.dependencies) await visit(dep, id)
  }

  for (const id of input.skills) await visit(id)
  return issues.length ? { ok: false, issues } : { ok: true, resolved }
}

/** Re-hashes every registry implementation and upserts one row per (skill, cli, version). */
export async function rescanSkillRegistry(
  db: PrismaClient,
  opts: { registry?: SkillRegistryEntry[]; repoRoot?: string; pluginRoot?: string; actorId?: string } = {}
): Promise<{ upserted: number; issues: SkillIssue[] }> {
  const loaded = opts.registry ? null : await loadDefaultSkillRegistry()
  const registry = opts.registry ?? loaded!.registry
  const roots = {
    repoRoot: opts.repoRoot ?? loaded!.repoRoot,
    pluginRoot: opts.pluginRoot ?? DEFAULT_PLUGIN_ROOT(),
  }
  const issues: SkillIssue[] = []
  const rows: { entry: SkillRegistryEntry; impl: Implementation; status: string }[] = []
  for (const entry of registry)
    for (const impl of entry.implementations) {
      const bad = await checkImplementation(entry.id, impl, roots)
      if (bad) issues.push({ ...bad, detail: `${impl.cli}: ${bad.detail ?? ""}`.trim() })
      rows.push({ entry, impl, status: bad?.code ?? "ok" })
    }
  await db.$transaction(async (tx) => {
    for (const { entry, impl, status } of rows) {
      const data = {
        path: impl.path,
        sha256: impl.sha256,
        description: entry.description ?? null,
        descriptionVi: entry.descriptionVi ?? null,
        inputs: entry.inputs,
        outputs: entry.outputs,
        dependencies: entry.dependencies,
        permissions: entry.permissions,
        status,
      }
      await tx.aiOfficeSkillRegistry.upsert({
        where: { skillId_cli_version: { skillId: entry.id, cli: impl.cli, version: entry.version } },
        create: { skillId: entry.id, cli: impl.cli, version: entry.version, ...data },
        update: data,
      })
    }
    await recordAuditLog(tx, {
      actor: opts.actorId ?? "system",
      action: "skills.rescan",
      target: "skill_registry",
      after: { upserted: rows.length, issues: issues.length },
    })
  })
  return { upserted: rows.length, issues }
}

const CAPS: Record<ValidCli, unknown> = { claude: claudeCaps, agy: agyCaps, codex: codexCaps }

/** `skill.loaded` may only be emitted when the T0 capability fixture says the CLI reports skill loading. */
export function cliReportsSkillLoad(cli: ValidCli): boolean {
  const c = CAPS[cli] as { invocationContract?: { skillAndRuleLoading?: { skillLoadReported?: unknown } } }
  return c.invocationContract?.skillAndRuleLoading?.skillLoadReported === true
}

export interface SkillDisplayCli {
  cli: ValidCli
  status: string
  sha256: string
  reportsSkillLoad: boolean
}

export interface SkillDisplayRow {
  skillId: string
  version: string
  description: string
  clis: SkillDisplayCli[]
  roles: string[]
  /** 1-based position of the skill in each role's profile list (1 = highest priority). */
  rolePriority: Record<string, number>
  hasIssues: boolean
}

export interface SkillRegistryDbRow {
  skillId: string
  version: string
  cli: string
  path?: string
  sha256: string
  description?: string | null
  descriptionVi?: string | null
  status: string
}

export interface AgentProfileDbRow {
  role: string
  skills: unknown
  enabled?: boolean
  projectId?: string | null
}

export function groupSkillsForDisplay(
  registryRows: SkillRegistryDbRow[],
  profiles: AgentProfileDbRow[],
  locale: string = "vi"
): SkillDisplayRow[] {
  const rolesBySkill = new Map<string, Set<string>>()
  const priorityBySkill = new Map<string, Record<string, number>>()
  for (const profile of profiles) {
    if (profile.enabled === false) continue
    if (profile.projectId !== undefined && profile.projectId !== null) continue

    let skillList: string[] = []
    if (Array.isArray(profile.skills)) {
      skillList = profile.skills.filter((s): s is string => typeof s === "string")
    } else if (typeof profile.skills === "string") {
      try {
        const parsed = JSON.parse(profile.skills)
        if (Array.isArray(parsed)) {
          skillList = parsed.filter((s): s is string => typeof s === "string")
        }
      } catch {
        // ignore invalid json
      }
    }

    for (const skill of skillList) {
      if (!rolesBySkill.has(skill)) {
        rolesBySkill.set(skill, new Set())
      }
      rolesBySkill.get(skill)!.add(profile.role)
    }
    skillList.forEach((skill, index) => {
      const byRole = priorityBySkill.get(skill) ?? {}
      byRole[profile.role] = Math.min(byRole[profile.role] ?? Infinity, index + 1)
      priorityBySkill.set(skill, byRole)
    })
  }

  const grouped = new Map<string, SkillRegistryDbRow[]>()
  for (const row of registryRows) {
    if (!grouped.has(row.skillId)) {
      grouped.set(row.skillId, [])
    }
    grouped.get(row.skillId)!.push(row)
  }

  const cliOrder: Record<ValidCli, number> = { claude: 0, agy: 1, codex: 2 }

  const result: SkillDisplayRow[] = []
  for (const [skillId, rows] of grouped.entries()) {
    const first = rows[0]
    const enDesc = rows.find((r) => r.description)?.description ?? ""
    const viDesc = rows.find((r) => r.descriptionVi)?.descriptionVi ?? ""

    const description = locale === "vi" ? viDesc || enDesc : enDesc || viDesc

    const clis: SkillDisplayCli[] = rows
      .filter((r): r is SkillRegistryDbRow & { cli: ValidCli } =>
        CLIS.includes(r.cli as ValidCli)
      )
      .map((r) => ({
        cli: r.cli as ValidCli,
        status: r.status,
        sha256: r.sha256,
        reportsSkillLoad: cliReportsSkillLoad(r.cli as ValidCli),
      }))
      .sort((a, b) => (cliOrder[a.cli] ?? 99) - (cliOrder[b.cli] ?? 99))

    const roles = Array.from(rolesBySkill.get(skillId) ?? []).sort()
    const hasIssues = clis.some((c) => c.status !== "ok")

    result.push({
      skillId,
      version: first.version,
      description,
      clis,
      roles,
      rolePriority: priorityBySkill.get(skillId) ?? {},
      hasIssues,
    })
  }

  return result.sort((a, b) => a.skillId.localeCompare(b.skillId))
}

export interface SkillRoleGroup {
  /** Role name, or null for skills no enabled profile uses. */
  role: string | null
  rows: SkillDisplayRow[]
}

/** Groups display rows by role; a skill used by several roles appears under each. Roles sorted by name, skills by priority in that role, unassigned last. */
export function groupSkillRowsByRole(rows: SkillDisplayRow[]): SkillRoleGroup[] {
  const byRole = new Map<string, SkillDisplayRow[]>()
  const unassigned: SkillDisplayRow[] = []
  for (const row of rows) {
    if (row.roles.length === 0) {
      unassigned.push(row)
      continue
    }
    for (const role of row.roles) {
      if (!byRole.has(role)) byRole.set(role, [])
      byRole.get(role)!.push(row)
    }
  }
  const groups: SkillRoleGroup[] = Array.from(byRole.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([role, groupRows]) => ({
      role,
      rows: [...groupRows].sort(
        (a, b) =>
          (a.rolePriority[role] ?? 99) - (b.rolePriority[role] ?? 99) ||
          a.skillId.localeCompare(b.skillId)
      ),
    }))
  if (unassigned.length > 0) groups.push({ role: null, rows: unassigned })
  return groups
}
