import "server-only"

import { createHash } from "node:crypto"
import fsp from "node:fs/promises"
import path from "node:path"
import { parse as parseYaml } from "yaml"
import { z } from "zod"
import { resolveConfigPath } from "./skills"
import { MAX_FIX_CYCLES } from "./verification"

export const KNOWN_STAGE_IDS = [
  "requirements",
  "planning",
  "architecture",
  "ui-design",
  "ux-research",
  "wireframe",
  "design-system",
  "design-validation",
  "approval",
  "design-approval",
  "implementation",
  "verification",
  "security",
  "browser-qa",
  "final-review",
  "git",
  "deploy-approval",
  "deployment",
] as const

export type KnownStageId = (typeof KNOWN_STAGE_IDS)[number]

export const DESIGN_STAGE_IDS = new Set<string>([
  "ui-design",
  "ux-research",
  "wireframe",
  "design-system",
  "design-validation",
])

export class WorkflowValidationError extends Error {
  constructor(message: string, public readonly issues?: unknown[]) {
    super(`Workflow validation error: ${message}`)
    this.name = "WorkflowValidationError"
  }
}

export const WorkflowWhenSchema = z
  .object({
    requires_ui: z.boolean().optional(),
    touches_backend: z.boolean().optional(),
    min_risk: z.enum(["medium", "high"]).optional(),
    release_requested: z.boolean().optional(),
    browser_qa_requested: z.boolean().optional(),
    target: z.enum(["staging", "production"]).optional(),
  })
  .strict()

export type WorkflowWhen = z.infer<typeof WorkflowWhenSchema>

export const WorkflowOnFailureSchema = z
  .object({
    goto: z.string().min(1),
    max_fix_cycles: z.number().int().min(1).max(MAX_FIX_CYCLES).optional(),
  })
  .strict()

export type WorkflowOnFailure = z.infer<typeof WorkflowOnFailureSchema>

export const WorkflowStageSchema = z
  .object({
    id: z.string().min(1),
    role: z.string().min(1).optional(),
    gate: z.literal("human").optional(),
    when: WorkflowWhenSchema.optional(),
    on_failure: WorkflowOnFailureSchema.optional(),
  })
  .strict()

export type WorkflowStageDef = z.infer<typeof WorkflowStageSchema>

export const WorkflowDefSchema = z
  .object({
    id: z.string().min(1),
    version: z.number().int().min(1),
    description: z.string().min(1).optional(),
    stages: z.array(WorkflowStageSchema).min(1),
  })
  .strict()

export interface WorkflowDef {
  id: string
  version: number
  description?: string
  stages: WorkflowStageDef[]
  sha256?: string
}

export interface ResolvedWorkflowStage {
  id: string
  role?: string
  gate?: "human"
  skipped: boolean
}

export interface WorkflowSnapshot {
  id: string
  version: number
  sha256: string
  stages: WorkflowStageDef[]
}

const sha256 = (content: string | Buffer) =>
  createHash("sha256").update(content).digest("hex")

/**
 * Parses and strictly validates workflow YAML text against schema and semantic invariants:
 * - Rejects unknown keys and expressions in `when`
 * - Rejects unknown stage IDs
 * - Rejects duplicate stage IDs
 * - Rejects `goto` targeting self, later stages, or unknown stages
 * - Rejects `max_fix_cycles` > MAX_FIX_CYCLES (3)
 */
export function parseWorkflowYaml(rawYaml: string): WorkflowDef {
  let raw: unknown
  try {
    raw = parseYaml(rawYaml)
  } catch (err) {
    throw new WorkflowValidationError(`Invalid YAML syntax: ${(err as Error).message}`)
  }

  const parsed = WorkflowDefSchema.safeParse(raw)
  if (!parsed.success) {
    throw new WorkflowValidationError(
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", "),
      parsed.error.issues
    )
  }

  const def = parsed.data
  const stageIds = new Set<string>()
  const idToIndex = new Map<string, number>()

  for (let i = 0; i < def.stages.length; i++) {
    const stage = def.stages[i]

    if (!KNOWN_STAGE_IDS.includes(stage.id as KnownStageId)) {
      throw new WorkflowValidationError(`Unknown stage id '${stage.id}'`)
    }

    if (stageIds.has(stage.id)) {
      throw new WorkflowValidationError(`Duplicate stage id '${stage.id}'`)
    }
    stageIds.add(stage.id)
    idToIndex.set(stage.id, i)
  }

  for (let i = 0; i < def.stages.length; i++) {
    const stage = def.stages[i]
    if (stage.on_failure) {
      const targetIndex = idToIndex.get(stage.on_failure.goto)
      if (targetIndex === undefined) {
        throw new WorkflowValidationError(
          `Stage '${stage.id}' on_failure references unknown stage '${stage.on_failure.goto}'`
        )
      }
      if (targetIndex >= i) {
        throw new WorkflowValidationError(
          `Stage '${stage.id}' on_failure.goto cannot target self or later stage '${stage.on_failure.goto}'`
        )
      }
      if (stage.on_failure.max_fix_cycles && stage.on_failure.max_fix_cycles > MAX_FIX_CYCLES) {
        throw new WorkflowValidationError(
          `Stage '${stage.id}' max_fix_cycles cannot exceed ${MAX_FIX_CYCLES}`
        )
      }
    }
  }

  return {
    ...def,
    sha256: sha256(rawYaml),
  }
}

/**
 * Loads all workflow definitions from directory (defaults to ai-office/config/workflows).
 */
export async function loadWorkflows(dir?: string): Promise<Map<string, WorkflowDef>> {
  const workflowDir = dir ?? resolveConfigPath("workflows")
  const entries = await fsp.readdir(workflowDir, { withFileTypes: true })
  const result = new Map<string, WorkflowDef>()

  for (const entry of entries) {
    if (!entry.isFile()) continue
    if (!entry.name.endsWith(".yaml") && !entry.name.endsWith(".yml")) continue

    const filePath = path.join(workflowDir, entry.name)
    const content = await fsp.readFile(filePath, "utf-8")
    const def = parseWorkflowYaml(content)
    result.set(def.id, def)
  }

  return result
}

/**
 * Resolves stages based on runtime context (requiresUi, releaseRequested, target).
 * Stage omitted by `when` is marked with `skipped: true`.
 */
export function resolveWorkflowStages(
  def: WorkflowDef | WorkflowSnapshot,
  ctx: {
    requiresUi: boolean
    touchesBackend?: boolean
    risk?: "low" | "medium" | "high"
    releaseRequested: boolean
    browserQaRequested?: boolean
    target?: string
  }
): ResolvedWorkflowStage[] {
  const browserQaRequested = ctx.browserQaRequested ?? false
  const touchesBackend = ctx.touchesBackend ?? true
  const risk = ctx.risk ?? "medium"
  return def.stages.map((stage) => {
    let skipped = false
    if (stage.when) {
      if (stage.when.requires_ui !== undefined && stage.when.requires_ui !== ctx.requiresUi) {
        skipped = true
      }
      if (stage.when.touches_backend !== undefined && stage.when.touches_backend !== touchesBackend) {
        skipped = true
      }
      if (stage.when.min_risk === "medium" && risk === "low" && !touchesBackend) {
        skipped = true
      }
      if (stage.when.min_risk === "high" && risk !== "high") {
        skipped = true
      }
      if (
        stage.when.release_requested !== undefined &&
        stage.when.release_requested !== ctx.releaseRequested
      ) {
        skipped = true
      }
      if (
        stage.when.browser_qa_requested !== undefined &&
        stage.when.browser_qa_requested !== browserQaRequested
      ) {
        skipped = true
      }
      if (stage.when.target !== undefined && stage.when.target !== ctx.target) {
        skipped = true
      }
    }

    return {
      id: stage.id,
      role: stage.role,
      gate: stage.gate,
      skipped,
    }
  })
}

/**
 * Generates an immutable workflow snapshot to be stored in taskRun.policySnapshot.workflow.
 */
export function workflowSnapshot(def: WorkflowDef): WorkflowSnapshot {
  const canonical = JSON.stringify({
    id: def.id,
    version: def.version,
    stages: def.stages,
  })
  return {
    id: def.id,
    version: def.version,
    sha256: def.sha256 ?? sha256(canonical),
    stages: def.stages,
  }
}
