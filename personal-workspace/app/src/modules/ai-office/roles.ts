import { z } from "zod"
import type { Capability } from "./execution-permissions"
import { type PrismaTransactionClient } from "./events"
import { isValidSelection, modelsFor } from "./model-catalog"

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

export const AgentProfileCreateSchema = z
  .object({
    projectId: z.string().nullable().optional(),
    stage: z.string().min(1, "Stage is required"),
    role: z.string().min(1, "Role is required"),
    cli: z.enum(VALID_CLIS, {
      message: "CLI must be one of: 'claude', 'agy', 'codex'",
    }),
    model: z.string().nullable().optional(),
    model_low_risk: z.string().min(1).nullable().optional(),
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
  .superRefine((data, ctx) => {
    for (const field of ["model", "model_low_risk"] as const) {
      const model = data[field]
      if (model === undefined || model === null || model === "") continue
      if (!isValidSelection(data.cli, model, data.effort)) {
        if (!modelsFor(data.cli).includes(model)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `Invalid model '${model}' for CLI '${data.cli}'.`,
          })
        } else {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["effort"],
            message: `Invalid effort '${data.effort}' for CLI '${data.cli}' and model '${model}'.`,
          })
        }
      }
    }
  })

export type AgentProfileCreateInput = z.input<typeof AgentProfileCreateSchema>
export type AgentProfileParsed = z.output<typeof AgentProfileCreateSchema>

export const AgentProfileUpdateSchema = z
  .object({
    cli: z.enum(VALID_CLIS).optional(),
    model: z.string().nullable().optional(),
    effort: z.string().nullable().optional(),
    skills: z.array(z.string()).optional(),
    permissions: AgentPermissionsSchema.optional(),
    enabled: z.boolean().optional(),
    expectedVersion: z.number().int().min(1, "expectedVersion is required for optimistic concurrency lock"),
  })
  .superRefine((data, ctx) => {
    if (data.cli && data.model !== undefined) {
      if (!isValidSelection(data.cli, data.model, data.effort)) {
        if (!data.model || !modelsFor(data.cli).includes(data.model)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["model"],
            message: `Invalid model '${data.model}' for CLI '${data.cli}'.`,
          })
        } else {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["effort"],
            message: `Invalid effort '${data.effort}' for CLI '${data.cli}' and model '${data.model}'.`,
          })
        }
      }
    }
  })

export type AgentProfileUpdateInput = z.infer<typeof AgentProfileUpdateSchema>

export interface ProfileSnapshotItem {
  stage: string
  role: string
  cli: string
  model: string | null
  model_low_risk?: string | null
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

export interface BaseProfileRecord {
  stage: string
  role: string
  cli: string
  model?: string | null
  model_low_risk?: string | null
  effort?: string | null
  skills?: unknown
  permissions?: unknown
  enabled?: boolean
  version?: number
}

function lowRiskModel(p: BaseProfileRecord): string | null {
  if (p.model_low_risk !== undefined) return p.model_low_risk
  // Optional profile metadata shares the existing JSON column; it grants no capabilities.
  const value = (p.permissions as Record<string, unknown> | null)?.model_low_risk
  return typeof value === "string" && value.length > 0 ? value : null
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
      model_low_risk: lowRiskModel(p),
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
      model_low_risk: lowRiskModel(p),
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
  const globalProfiles = await tx.aiOfficeAgentProfile.findMany({
    where: { projectId: null },
    orderBy: [{ stage: "asc" }, { role: "asc" }],
  })

  let projectProfiles: BaseProfileRecord[] = []
  if (projectId) {
    projectProfiles = await tx.aiOfficeAgentProfile.findMany({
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

/** Role ceilings apply even to misconfigured profiles; skills are deliberately absent. */
export function rolePermissionLimits(stage: string, role: string): Capability[] {
  if (role === "platform" && ["setup", "git", "push", "deployment", "preflight"].includes(stage)) return ["start", "artifacts", "fs.read", "fs.write", "network", "git", "database", "deploy", "script"]
  const base: Capability[] = ["start", "artifacts", "fs.read"]
  if (stage === "implementation" && role === "developer") return [...base, "fs.write", "script", "network"]
  if (stage === "git" && role === "git-manager") return [...base, "git"]
  if (["verification", "browser-qa"].includes(stage)) return [...base, "script", "network"]
  return base
}

/** Profile requests are declarations, not grants. Never consult skills or another stage's profile. */
export function requestedRoleCapabilities(stage: string, p: Record<string, unknown>): Capability[] {
  const requested: Capability[] = ["start", "artifacts"]
  if (p.fs === "read" || p.fs === "read_write") requested.push("fs.read")
  if (p.fs === "read_write") requested.push("fs.write")
  if (p.git === true) requested.push("git")
  if (p.network === true) requested.push("network")
  if (p.deploy === true) requested.push("deploy")
  if (p.script === true || ["verification", "browser-qa"].includes(stage)) requested.push("script")
  return requested
}
