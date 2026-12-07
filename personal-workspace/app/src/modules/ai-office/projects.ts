import { z } from "zod"

export const DeployConfigSchema = z
  .object({
    staging: z.union([z.array(z.string()), z.string()]).optional(),
    production: z.union([z.array(z.string()), z.string()]).optional(),
    rollback: z.union([z.array(z.string()), z.string()]).optional(),
    description: z.string().optional(),
    env: z.record(z.string(), z.string()).optional(),
    /** Shared branch: tasks are cut from it and merged back into it (stage Push). */
    integrationBranch: z.string().refine(isValidGitBranch, { message: "Invalid git branch name" }).optional(),
    /** Stage Deployment: rebuild the app container from the shared branch with `docker compose`. */
    deploy: z
      .object({
        composeFile: z.string().min(1),
        projectName: z.string().min(1),
        appDir: z.string().min(1).optional(),
        port: z.number().int().min(1).max(65535).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .nullable()
  .optional()

export type DeployConfig = z.infer<typeof DeployConfigSchema>

const GIT_BRANCH_REGEX = /^(?!\/)(?!.*(?:[/.]\.|\/\/|@\{|\\))[a-zA-Z0-9_\-./]+(?<![/.])$/

export function isValidGitBranch(branch: string): boolean {
  if (!branch || branch.trim().length === 0) return false
  if (branch.length > 255) return false
  return GIT_BRANCH_REGEX.test(branch)
}

export function validateRepoRoot(repoRoot: string): void {
  if (!repoRoot || repoRoot.trim().length === 0) {
    throw new Error("Repository root path is required.")
  }
  const trimmed = repoRoot.trim()
  if (trimmed.includes("\0")) {
    throw new Error("Repository root contains null bytes.")
  }
  // Must look like an absolute Windows path (e.g. C:\... or D:/...) or Unix path (/...)
  const isWindowsAbsolute = /^[a-zA-Z]:[/\\]/.test(trimmed)
  const isUnixAbsolute = trimmed.startsWith("/")
  if (!isWindowsAbsolute && !isUnixAbsolute) {
    throw new Error(`Repository root '${repoRoot}' must be an absolute directory path.`)
  }
}

export function validateProtectedBranches(
  protectedBranches: string[],
  defaultBranch: string
): string[] {
  if (!defaultBranch || typeof defaultBranch !== "string" || !isValidGitBranch(defaultBranch)) {
    throw new Error(`Default branch name '${defaultBranch}' is invalid.`)
  }

  if (!Array.isArray(protectedBranches) || protectedBranches.length === 0) {
    throw new Error("Protected branches list cannot be empty.")
  }

  for (const b of protectedBranches) {
    if (!isValidGitBranch(b)) {
      throw new Error(`Protected branch name '${b}' is invalid.`)
    }
  }

  // Ensure default branch is among protected branches
  const set = new Set(protectedBranches)
  if (!set.has(defaultBranch)) {
    set.add(defaultBranch)
  }

  return Array.from(set)
}

export const ProjectCreateSchemaExtended = z.object({
  key: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-z0-9-_]+$/i, "Project key must be alphanumeric or hyphen/underscore"),
  name: z.string().min(1).max(100),
  repoRoot: z.string().min(1),
  defaultBranch: z
    .string()
    .min(1)
    .refine(isValidGitBranch, { message: "Invalid git branch name" })
    .default("main"),
  protectedBranches: z
    .array(z.string().refine(isValidGitBranch, { message: "Invalid git branch name" }))
    .default(["main"]),
  concurrencyLimit: z.number().int().min(1).max(10).default(1),
  deployConfig: DeployConfigSchema,
  ownerId: z.string().min(1),
})

export const ProjectUpdateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  repoRoot: z.string().min(1).optional(),
  defaultBranch: z
    .string()
    .min(1)
    .refine(isValidGitBranch, { message: "Invalid git branch name" })
    .optional(),
  protectedBranches: z
    .array(z.string().refine(isValidGitBranch, { message: "Invalid git branch name" }))
    .min(1)
    .optional(),
  concurrencyLimit: z.number().int().min(1).max(10).optional(),
  deployConfig: DeployConfigSchema,
  expectedVersion: z.number().int().min(1, "expectedVersion is required for optimistic concurrency lock"),
})

export type ProjectUpdateInput = z.infer<typeof ProjectUpdateSchema>
