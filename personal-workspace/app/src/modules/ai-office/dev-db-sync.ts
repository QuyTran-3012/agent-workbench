import fs from "node:fs/promises"
import path from "node:path"
import { dbKey, type ProjectDb } from "./db-provision"
import { runNodeScript, type HostCommandRunner, type ProcessExecutionResult } from "./process"

/** Runs the project's own Prisma CLI with the given env (never through a shell or npx). */
export type PrismaRunner = (
  args: string[],
  opts: { cwd: string; env: Record<string, string> }
) => Promise<ProcessExecutionResult>

function defaultRunPrisma(args: string[], opts: { cwd: string; env: Record<string, string> }) {
  const cli = path.join(opts.cwd, "node_modules", "prisma", "build", "index.js")
  return runNodeScript(cli, args, { cwd: opts.cwd, env: opts.env, timeoutMs: 10 * 60_000 })
}

export type DevSyncResult =
  | { kind: "up-to-date" }
  | { kind: "deployed"; dump: string; migrations: string[] }
  | { kind: "needs-approval"; migrations: { name: string; statements: string[] }[] }
  | { kind: "restored"; dump: string; error: string }

const MAX_DUMPS = 5
const MAX_STATEMENT_LENGTH = 200

const DESTRUCTIVE_PATTERNS: readonly RegExp[] = [
  /\bDROP\s+TABLE\b/i,
  /\bDROP\s+COLUMN\b/i,
  /\bTRUNCATE\b/i,
  /\bDELETE\s+FROM\b/i,
  /\bALTER\s+(?:TABLE\s+[\s\S]+?\s+ALTER\s+(?:COLUMN\s+)?|COLUMN\s+)[\s\S]+?\bTYPE\b|\bALTER\s+TYPE\b/i,
]

function stripSqlComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\r\n]*/g, " ")
}

/**
 * Scans SQL text for destructive statements (`DROP TABLE`, `DROP COLUMN`,
 * `TRUNCATE`, `DELETE FROM`, `ALTER ... TYPE`), returning each matching
 * statement normalized and trimmed to 200 characters.
 */
export function findDestructive(sql: string): string[] {
  const cleaned = stripSqlComments(sql)
  const matches: string[] = []
  for (const raw of cleaned.split(";")) {
    const stmt = raw.replace(/\s+/g, " ").trim()
    if (!stmt) continue
    if (DESTRUCTIVE_PATTERNS.some((pattern) => pattern.test(stmt))) {
      matches.push(stmt.slice(0, MAX_STATEMENT_LENGTH))
    }
  }
  return matches
}

function collectSecrets(db: ProjectDb): string[] {
  const secrets = new Set<string>()
  for (const rawUrl of [db.urls.dev, db.urls.test, db.urls.shadow]) {
    if (!rawUrl) continue
    secrets.add(rawUrl)
    try {
      const parsed = new URL(rawUrl)
      if (parsed.password) {
        secrets.add(parsed.password)
        secrets.add(decodeURIComponent(parsed.password))
      }
    } catch {
      // ignore unparseable URL
    }
  }
  return [...secrets]
}

function redactSecrets(text: string, secrets: string[]): string {
  let out = text
  for (const s of secrets) {
    if (s) out = out.split(s).join("[REDACTED]")
  }
  return out
}

function parsePendingMigrations(output: string): { hasHeader: boolean; names: string[] } {
  const lines = output.split(/\r?\n/)
  const headerIdx = lines.findIndex((line) =>
    /Following migration(?:\(s\))? have not yet been applied/i.test(line)
  )
  if (headerIdx === -1) {
    return { hasHeader: false, names: [] }
  }

  const names: string[] = []
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const trimmed = lines[i].trim()
    if (!trimmed) {
      if (names.length > 0) break
      continue
    }
    if (!/^[A-Za-z0-9_.-]+$/.test(trimmed)) break
    names.push(trimmed)
  }
  return { hasHeader: true, names }
}

async function pruneOldDumps(dumpDir: string, keep: number): Promise<void> {
  const entries = await fs.readdir(dumpDir, { withFileTypes: true })
  const dumpFiles = entries.filter((e) => e.isFile() && e.name.endsWith(".sql"))
  if (dumpFiles.length <= keep) return

  const withStats = await Promise.all(
    dumpFiles.map(async (entry) => {
      const fullPath = path.join(dumpDir, entry.name)
      const stat = await fs.stat(fullPath)
      return { name: entry.name, fullPath, mtimeMs: stat.mtimeMs }
    })
  )

  withStats.sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name))
  for (const stale of withStats.slice(keep)) {
    await fs.rm(stale.fullPath, { force: true })
  }
}

/**
 * Keeps a project's `<key>_dev` database in sync with `main`'s Prisma migrations.
 * Checks pending migrations, requires approval for destructive SQL unless already
 * approved, dumps the dev DB (keeping the newest 5), deploys migrations, and
 * restores from the dump if `prisma migrate deploy` fails.
 */
export async function syncDevDb(input: {
  db: ProjectDb
  appDirInMain: string
  storageRoot: string
  approvedMigrations: string[]
  run: HostCommandRunner
  runPrisma?: PrismaRunner
}): Promise<DevSyncResult> {
  const prisma = input.runPrisma ?? defaultRunPrisma
  const runPrismaWithDevUrl = (args: string[]) =>
    prisma(args, { cwd: input.appDirInMain, env: { DATABASE_URL: input.db.urls.dev } })
  const secrets = collectSecrets(input.db)
  const db = dbKey(input.db.key)
  const composeProject = `${input.db.key}-db`
  const composeDir = path.dirname(input.db.composeFile)

  // Nothing is merged to main yet (for example a new project whose app only exists on a task branch): nothing to sync.
  try {
    await fs.access(path.join(input.appDirInMain, "prisma", "schema.prisma"))
  } catch {
    return { kind: "up-to-date" }
  }

  const statusRes = await runPrismaWithDevUrl(["migrate", "status"])

  const combinedStatus = `${statusRes.stdout}\n${statusRes.stderr}`
  const { hasHeader, names: pending } = parsePendingMigrations(combinedStatus)

  if (statusRes.exitCode !== 0 && !hasHeader) {
    throw new Error(
      `prisma migrate status failed (exit ${statusRes.exitCode}): ${
        redactSecrets((statusRes.stderr || statusRes.stdout).trim(), secrets) ||
        `prisma could not start in ${input.appDirInMain} (run npm ci there?)`
      }`
    )
  }

  if (pending.length === 0) {
    return { kind: "up-to-date" }
  }

  const needsApproval: { name: string; statements: string[] }[] = []
  for (const name of pending) {
    const sqlPath = path.join(input.appDirInMain, "prisma", "migrations", name, "migration.sql")
    let sql = ""
    try {
      sql = await fs.readFile(sqlPath, "utf8")
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err
    }
    const statements = findDestructive(sql)
    if (statements.length > 0 && !input.approvedMigrations.includes(name)) {
      needsApproval.push({ name, statements })
    }
  }

  if (needsApproval.length > 0) {
    return { kind: "needs-approval", migrations: needsApproval }
  }

  const dumpDir = path.join(input.storageRoot, "db-dumps", input.db.key)
  await fs.mkdir(dumpDir, { recursive: true })
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
  const dumpPath = path.join(dumpDir, `${timestamp}.sql`)

  const dumpRes = await input.run(
    "docker",
    [
      "compose",
      "-f",
      input.db.composeFile,
      "-p",
      composeProject,
      "exec",
      "-T",
      "db",
      "pg_dump",
      "--clean",
      "--if-exists",
      "-U",
      db,
      `${db}_dev`,
    ],
    { cwd: composeDir }
  )
  if (dumpRes.exitCode !== 0) {
    throw new Error(
      `pg_dump failed for ${db}_dev (exit ${dumpRes.exitCode}): ${redactSecrets(
        dumpRes.stderr.trim(),
        secrets
      )}`
    )
  }

  await fs.writeFile(dumpPath, dumpRes.stdout, "utf8")
  await pruneOldDumps(dumpDir, MAX_DUMPS)

  const deployRes = await runPrismaWithDevUrl(["migrate", "deploy"])

  if (deployRes.exitCode === 0) {
    return { kind: "deployed", dump: dumpPath, migrations: pending }
  }

  const deployError = redactSecrets(
    deployRes.stderr.trim() ||
      deployRes.stdout.trim() ||
      `prisma migrate deploy exited with code ${deployRes.exitCode}`,
    secrets
  )

  const dumpContent = await fs.readFile(dumpPath, "utf8")
  const restoreRes = await input.run(
    "docker",
    [
      "compose",
      "-f",
      input.db.composeFile,
      "-p",
      composeProject,
      "exec",
      "-T",
      "db",
      "psql",
      "-U",
      db,
      "-d",
      `${db}_dev`,
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { cwd: composeDir, input: dumpContent }
  )
  if (restoreRes.exitCode !== 0) {
    throw new Error(
      `prisma migrate deploy failed (${deployError}) AND psql restore failed (exit ${restoreRes.exitCode}): ${redactSecrets(
        restoreRes.stderr.trim(),
        secrets
      )}`
    )
  }

  return { kind: "restored", dump: dumpPath, error: deployError }
}
