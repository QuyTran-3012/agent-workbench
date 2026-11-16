import fs from "node:fs"
import path from "node:path"
import { parse as parseYaml } from "yaml"
import { z } from "zod"
import { type PrismaTransactionClient } from "./events"

export const VALID_CLIS = ["claude", "agy", "codex"] as const
export type ValidCli = (typeof VALID_CLIS)[number]

export const APPROVER_ROLES = [
  "plan-approver",
  "design-approver",
  "deploy-approver",
  "human-approver",
  "approver",
  "reviewer-gate",
] as const

export class ApproverRoleCannotHaveCliError extends Error {
  constructor(public readonly role: string) {
    super(`Role '${role}' is a human approval gate and cannot be assigned a CLI.`)
    this.name = "ApproverRoleCannotHaveCliError"
  }
}

export function isApproverRole(role: string): boolean {
  if (!role) return false
  const lower = role.toLowerCase().trim()
  return (
    APPROVER_ROLES.includes(lower as (typeof APPROVER_ROLES)[number]) ||
    lower.includes("approver")
  )
}

export function assertNonApproverCli(role: string, cli?: string | null): void {
  if (cli && cli.trim() !== "" && isApproverRole(role)) {
    throw new ApproverRoleCannotHaveCliError(role)
  }
}

export const AgentPermissionsSchema = z
  .object({
    fs: z.enum(["read", "read_write", "none"]).default("read"),
    git: z.boolean().default(false),
    network: z.boolean().default(false),
    deploy: z.boolean().default(false),
  })
  .passthrough()

export const AgentProfileCreateSchema = z.object({
  projectId: z.string().nullable().optional(),
  stage: z.string().min(1, "Stage is required"),
  role: z.string().min(1, "Role is required"),
  cli: z.enum(VALID_CLIS, {
    message: "CLI must be one of: 'claude', 'agy', 'codex'",
  }),
  model: z.string().nullable().optional(),
  effort: z.string().nullable().optional(),
  skills: z.array(z.string()).default([]),
  permissions: AgentPermissionsSchema.default({
    fs: "read",
    git: false,
    network: false,
    deploy: false,
  }),
  enabled: z.boolean().default(true),
})

export type AgentProfileCreateInput = z.input<typeof AgentProfileCreateSchema>
export type AgentProfileParsed = z.output<typeof AgentProfileCreateSchema>

export const AgentProfileUpdateSchema = z.object({
  cli: z.enum(VALID_CLIS).optional(),
  model: z.string().nullable().optional(),
  effort: z.string().nullable().optional(),
  skills: z.array(z.string()).optional(),
  permissions: AgentPermissionsSchema.optional(),
  enabled: z.boolean().optional(),
  expectedVersion: z.number().int().min(1, "expectedVersion is required for optimistic concurrency lock"),
})

export type AgentProfileUpdateInput = z.infer<typeof AgentProfileUpdateSchema>

export interface ProfileSnapshotItem {
  stage: string
  role: string
  cli: string
  model: string | null
  effort: string | null
  skills: string[]
  permissions: Record<string, unknown>
  enabled: boolean
  source: "project" | "global"
  version: number
}

export interface ProfileSnapshot {
  capturedAt: string
  projectId: string | null
  profiles: ProfileSnapshotItem[]
}

/**
 * Check if Developer role (or implementation stage) and QA Engineer role (or verification stage)
 * are assigned to the same CLI. Returns a warning message if conflicting, null otherwise.
 */
export function checkDeveloperQaCliConflict(
  profiles: Array<{ stage: string; role: string; cli: string }>
): string | null {
  const developer = profiles.find(
    (p) => p.role === "developer" || p.stage === "implementation"
  )
  const qa = profiles.find(
    (p) => p.role === "qa-engineer" || p.stage === "verification"
  )

  if (developer && qa && developer.cli && qa.cli && developer.cli === qa.cli) {
    return `Developer và QA Engineer đang dùng chung CLI '${developer.cli}'. Khuyến nghị tách riêng để đảm bảo tính khách quan khi kiểm thử.`
  }

  return null
}

/**
 * Loads default seed profiles from profiles.yaml in personal-workspace/ai-office-clone/config/agents/profiles.yaml
 */
export function loadSeedProfilesFromYaml(customPath?: string): AgentProfileCreateInput[] {
  let filePath = customPath
  if (!filePath) {
    // Attempt standard locations
    const possiblePaths = [
      path.resolve(process.cwd(), "../ai-office-clone/config/agents/profiles.yaml"),
      path.resolve(process.cwd(), "ai-office-clone/config/agents/profiles.yaml"),
      path.resolve(__dirname, "../../../../../ai-office-clone/config/agents/profiles.yaml"),
      path.resolve(__dirname, "../../../../ai-office-clone/config/agents/profiles.yaml"),
    ]
    for (const p of possiblePaths) {
      if (fs.existsSync(p)) {
        filePath = p
        break
      }
    }
  }

  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error(`Seed profiles configuration YAML not found at: ${filePath ?? "unknown path"}`)
  }

  const raw = fs.readFileSync(filePath, "utf-8")
  const parsed = parseYaml(raw)
  if (!parsed || !Array.isArray(parsed.profiles)) {
    throw new Error("Invalid profiles.yaml structure: missing 'profiles' array.")
  }

  return parsed.profiles.map((item: unknown) => {
    const validated = AgentProfileCreateSchema.parse(item)
    assertNonApproverCli(validated.role, validated.cli)
    return validated
  })
}

export interface BaseProfileRecord {
  stage: string
  role: string
  cli: string
  model?: string | null
  effort?: string | null
  skills?: unknown
  permissions?: unknown
  enabled?: boolean
  version?: number
}

/**
 * Merges project-specific profiles with global profiles.
 * Project profile overrides global profile for the same (stage, role).
 */
export function resolveEffectiveProfiles(
  globalProfiles: BaseProfileRecord[],
  projectProfiles: BaseProfileRecord[] = []
): ProfileSnapshotItem[] {
  const map = new Map<string, ProfileSnapshotItem>()

  for (const p of globalProfiles) {
    const key = `${p.stage}::${p.role}`
    map.set(key, {
      stage: p.stage,
      role: p.role,
      cli: p.cli,
      model: p.model ?? null,
      effort: p.effort ?? null,
      skills: Array.isArray(p.skills) ? (p.skills as string[]) : [],
      permissions: (typeof p.permissions === "object" && p.permissions ? p.permissions : {}) as Record<string, unknown>,
      enabled: p.enabled ?? true,
      source: "global",
      version: p.version ?? 1,
    })
  }

  for (const p of projectProfiles) {
    const key = `${p.stage}::${p.role}`
    map.set(key, {
      stage: p.stage,
      role: p.role,
      cli: p.cli,
      model: p.model ?? null,
      effort: p.effort ?? null,
      skills: Array.isArray(p.skills) ? (p.skills as string[]) : [],
      permissions: (typeof p.permissions === "object" && p.permissions ? p.permissions : {}) as Record<string, unknown>,
      enabled: p.enabled ?? true,
      source: "project",
      version: p.version ?? 1,
    })
  }

  return Array.from(map.values())
}

/**
 * Captures an immutable snapshot of effective agent profiles for a project or global run.
 */
export async function captureProfileSnapshot(
  tx: PrismaTransactionClient,
  projectId?: string | null
): Promise<ProfileSnapshot> {
  const globalProfiles = await tx.aiOfficeCloneAgentProfile.findMany({
    where: { projectId: null },
    orderBy: [{ stage: "asc" }, { role: "asc" }],
  })

  let projectProfiles: BaseProfileRecord[] = []
  if (projectId) {
    projectProfiles = await tx.aiOfficeCloneAgentProfile.findMany({
      where: { projectId },
      orderBy: [{ stage: "asc" }, { role: "asc" }],
    })
  }

  const effective = resolveEffectiveProfiles(globalProfiles, projectProfiles)

  return {
    capturedAt: new Date().toISOString(),
    projectId: projectId ?? null,
    profiles: effective,
  }
}
