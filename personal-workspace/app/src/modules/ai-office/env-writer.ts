import fs from "node:fs/promises"
import path from "node:path"
import type { ProjectDb } from "./db-provision"
import type { HostCommandRunner } from "./process"

export const DB_ENV_KEYS = [
  "DATABASE_URL",
  "DATABASE_URL_TEST",
  "SHADOW_DATABASE_URL",
] as const

export interface EnvExampleEntry {
  key: string
  comment: string
}

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

function secretsFilePath(key: string, storageRoot: string): string {
  if (!key || key.includes("/") || key.includes("\\") || key.includes("..")) {
    throw new Error(`Invalid project key for secrets path: ${key}`)
  }
  return path.join(storageRoot, "secrets", key, "env.json")
}

function parseEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const normalized = line.startsWith("export ") ? line.slice(7).trim() : line
    const eqIdx = normalized.indexOf("=")
    if (eqIdx <= 0) continue
    const k = normalized.slice(0, eqIdx).trim()
    if (!ENV_KEY_PATTERN.test(k)) continue
    let v = normalized.slice(eqIdx + 1).trim()
    if (
      (v.startsWith('"') && v.endsWith('"') && v.length >= 2) ||
      (v.startsWith("'") && v.endsWith("'") && v.length >= 2)
    ) {
      v = v.slice(1, -1)
    }
    result[k] = v
  }
  return result
}

function serializeEnvFile(vars: Record<string, string>): string {
  return (
    Object.entries(vars)
      .map(([k, v]) => `${k}=${v}`)
      .join("\n") + "\n"
  )
}

async function readOptionalFile(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf8")
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null
    throw err
  }
}

async function ensureEnvGitignored(
  dir: string,
  run: HostCommandRunner
): Promise<void> {
  const check = await run("git", ["check-ignore", "-q", ".env"], { cwd: dir })
  if (check.exitCode === 0) return

  const gitignorePath = path.join(dir, ".gitignore")
  const existing = (await readOptionalFile(gitignorePath)) ?? ""
  const lines = existing.split(/\r?\n/).map((l) => l.trim())
  if (lines.includes(".env")) return

  const prefix = existing.length > 0 && !existing.endsWith("\n") ? "\n" : ""
  await fs.writeFile(gitignorePath, `${existing}${prefix}.env\n`, "utf8")
}

async function writeSecretFile(filePath: string, content: string): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(tmpPath, content, { encoding: "utf8", mode: 0o600 })
  await fs.chmod(tmpPath, 0o600)
  await fs.rename(tmpPath, filePath)
}

/**
 * Reads `.env.example` in `appDir`, returning each variable key paired with
 * any preceding `#` comment lines. Returns `[]` if `.env.example` is absent.
 */
export async function readEnvExample(appDir: string): Promise<EnvExampleEntry[]> {
  const content = await readOptionalFile(path.join(appDir, ".env.example"))
  if (content === null) return []

  const entries: EnvExampleEntry[] = []
  const seen = new Set<string>()
  let pendingComments: string[] = []

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    if (line.startsWith("#")) {
      const text = line.replace(/^#+\s*/, "").trim()
      if (text) pendingComments.push(text)
      continue
    }

    const normalized = line.startsWith("export ") ? line.slice(7).trim() : line
    const eqIdx = normalized.indexOf("=")
    if (eqIdx <= 0) {
      pendingComments = []
      continue
    }

    const key = normalized.slice(0, eqIdx).trim()
    if (!ENV_KEY_PATTERN.test(key)) {
      pendingComments = []
      continue
    }

    const comment = pendingComments.join(" ")
    pendingComments = []
    if (!seen.has(key)) {
      seen.add(key)
      entries.push({ key, comment })
    }
  }

  return entries
}

/**
 * Loads stored project secrets from `<storageRoot>/secrets/<key>/env.json`.
 * Returns `{}` if the file does not exist yet.
 */
export async function loadProjectSecrets(
  key: string,
  storageRoot: string
): Promise<Record<string, string>> {
  const raw = await readOptionalFile(secretsFilePath(key, storageRoot))
  if (raw === null) return {}

  const parsed: unknown = JSON.parse(raw)
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {}
  }

  const result: Record<string, string> = {}
  for (const [k, v] of Object.entries(parsed)) {
    if (typeof v === "string") {
      result[k] = v
    }
  }
  return result
}

/**
 * Merges `values` into `<storageRoot>/secrets/<key>/env.json` with mode `0o600`.
 */
export async function saveProjectSecrets(
  key: string,
  storageRoot: string,
  values: Record<string, string>
): Promise<void> {
  const filePath = secretsFilePath(key, storageRoot)
  const existing = await loadProjectSecrets(key, storageRoot)
  const merged = { ...existing, ...values }
  await writeSecretFile(filePath, `${JSON.stringify(merged, null, 2)}\n`)
}

/**
 * Writes `.env` in both the worktree and main app directories if all non-DB
 * keys from `.env.example` have stored values. Otherwise returns the missing
 * keys without modifying `.env` or `.gitignore`.
 */
export async function writeEnvFiles(input: {
  db: ProjectDb
  appDirInWorktree: string
  appDirInMain: string
  key: string
  storageRoot: string
  run: HostCommandRunner
}): Promise<{ missing: EnvExampleEntry[] }> {
  const exampleEntries = await readEnvExample(input.appDirInWorktree)
  const secrets = await loadProjectSecrets(input.key, input.storageRoot)
  const dbKeySet = new Set<string>(DB_ENV_KEYS)

  const missing = exampleEntries.filter(
    (entry) =>
      !dbKeySet.has(entry.key) &&
      (secrets[entry.key] === undefined || secrets[entry.key] === "")
  )

  if (missing.length > 0) {
    return { missing }
  }

  const secretOverrides: Record<string, string> = {}
  for (const entry of exampleEntries) {
    if (!dbKeySet.has(entry.key)) {
      secretOverrides[entry.key] = secrets[entry.key]
    }
  }

  const worktreeVars: Record<string, string> = {
    DATABASE_URL: input.db.urls.test,
    DATABASE_URL_TEST: input.db.urls.test,
    SHADOW_DATABASE_URL: input.db.urls.shadow,
    ...secretOverrides,
  }

  const existingMainRaw = await readOptionalFile(
    path.join(input.appDirInMain, ".env")
  )
  const existingMainVars =
    existingMainRaw !== null ? parseEnvFile(existingMainRaw) : {}

  const mainVars: Record<string, string> = {
    ...existingMainVars,
    ...secretOverrides,
    DATABASE_URL: input.db.urls.dev,
    DATABASE_URL_TEST: input.db.urls.test,
    SHADOW_DATABASE_URL: input.db.urls.shadow,
  }

  // A task that creates the app from scratch has no app folder yet: nothing to configure, and creating the folder
  // here would get in the way of the scaffold. Later tasks find it (the prerequisite's work is merged first).
  const worktreeExists = await fs
    .stat(input.appDirInWorktree)
    .then((st) => st.isDirectory())
    .catch(() => false)
  if (worktreeExists) {
    await ensureEnvGitignored(input.appDirInWorktree, input.run)
    await writeSecretFile(
      path.join(input.appDirInWorktree, ".env"),
      serializeEnvFile(worktreeVars)
    )
  }

  // Only when the app already exists in the main checkout: never create files in a folder that is still empty there.
  const mainExists = await fs
    .stat(input.appDirInMain)
    .then((st) => st.isDirectory())
    .catch(() => false)
  if (mainExists) {
    await ensureEnvGitignored(input.appDirInMain, input.run)
    await writeSecretFile(
      path.join(input.appDirInMain, ".env"),
      serializeEnvFile(mainVars)
    )
  }

  return { missing: [] }
}
