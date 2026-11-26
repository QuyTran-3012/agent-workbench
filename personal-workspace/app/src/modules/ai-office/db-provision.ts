import crypto from "node:crypto"
import fs from "node:fs/promises"
import net from "node:net"
import path from "node:path"
import type { HostCommandRunner } from "./process"

export interface ProjectDb {
  key: string
  port: number
  composeFile: string
  urls: { dev: string; test: string; shadow: string } // contain passwords: never log
}

const BASE_PORT = 5434
const MAX_PORT_SCAN = 100
const PG_ISREADY_TRIES = 30
const PG_ISREADY_DELAY_MS = 1000

/**
 * Normalizes a project key into a safe PostgreSQL identifier prefix.
 * Lowercases and replaces every run of non-[a-z0-9] with `_`.
 */
export function dbKey(projectKey: string): string {
  const normalized = projectKey
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
  if (!normalized) {
    throw new Error(`Invalid project key for database naming: ${projectKey}`)
  }
  return normalized
}

function defaultIsPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once("error", () => resolve(false))
    server.once("listening", () => {
      server.close(() => resolve(true))
    })
    server.listen(port, "127.0.0.1")
  })
}

function parseEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const eqIdx = line.indexOf("=")
    if (eqIdx <= 0) continue
    const k = line.slice(0, eqIdx).trim()
    let v = line.slice(eqIdx + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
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

async function ensureEnvDbGitignored(projectPath: string, run: HostCommandRunner): Promise<void> {
  const check = await run("git", ["check-ignore", "-q", ".env.db"], { cwd: projectPath })
  if (check.exitCode === 0) return

  const gitignorePath = path.join(projectPath, ".gitignore")
  let existing = ""
  try {
    existing = await fs.readFile(gitignorePath, "utf8")
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err
  }

  const lines = existing.split(/\r?\n/).map((l) => l.trim())
  if (lines.includes(".env.db")) return

  const prefix = existing.length > 0 && !existing.endsWith("\n") ? "\n" : ""
  await fs.writeFile(gitignorePath, `${existing}${prefix}.env.db\n`, "utf8")
}

async function ensureEnvDb(
  projectPath: string,
  db: string,
  run: HostCommandRunner
): Promise<{ postgresPassword: string; devPassword: string; testerPassword: string }> {
  await ensureEnvDbGitignored(projectPath, run)

  const envDbPath = path.join(projectPath, ".env.db")
  const upper = db.toUpperCase()
  const pgKey = "POSTGRES_PASSWORD"
  const devKey = `DB_PASSWORD_${upper}`
  const testerKey = `DB_PASSWORD_${upper}_TESTER`

  let existingContent = ""
  let existingVars: Record<string, string> = {}
  let fileExists = false
  try {
    existingContent = await fs.readFile(envDbPath, "utf8")
    existingVars = parseEnvFile(existingContent)
    fileExists = true
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err
  }

  const merged: Record<string, string> = { ...existingVars }
  let changed = !fileExists
  for (const requiredKey of [pgKey, devKey, testerKey]) {
    if (!merged[requiredKey]) {
      merged[requiredKey] = crypto.randomBytes(24).toString("base64url")
      changed = true
    }
  }

  if (changed) {
    await fs.writeFile(envDbPath, serializeEnvFile(merged), { encoding: "utf8", mode: 0o600 })
    await fs.chmod(envDbPath, 0o600)
  }

  return {
    postgresPassword: merged[pgKey],
    devPassword: merged[devKey],
    testerPassword: merged[testerKey],
  }
}

function parseComposePort(content: string): number | null {
  const match = content.match(/127\.0\.0\.1:(\d+):5432/)
  if (!match) return null
  const port = Number(match[1])
  return Number.isInteger(port) && port > 0 ? port : null
}

async function collectClaimedPorts(projectPath: string, run: HostCommandRunner): Promise<Set<number>> {
  const claimed = new Set<number>()
  const searchRoots = new Set<string>([path.dirname(projectPath)])

  const topRes = await run("git", ["rev-parse", "--show-toplevel"], { cwd: projectPath })
  if (topRes.exitCode === 0) {
    const top = topRes.stdout.trim()
    if (top) searchRoots.add(top)
  }

  const composeCandidates = new Set<string>()
  for (const root of searchRoots) {
    composeCandidates.add(path.join(root, "docker-compose.db.yml"))
    try {
      const entries = await fs.readdir(root, { withFileTypes: true })
      for (const entry of entries) {
        if (entry.isDirectory()) {
          composeCandidates.add(path.join(root, entry.name, "docker-compose.db.yml"))
        }
      }
    } catch {
      // ignore unreadable root
    }
  }

  for (const file of composeCandidates) {
    try {
      const content = await fs.readFile(file, "utf8")
      const port = parseComposePort(content)
      if (port !== null) claimed.add(port)
    } catch {
      // file does not exist or is unreadable
    }
  }

  return claimed
}

async function allocatePort(
  projectPath: string,
  run: HostCommandRunner,
  isPortFree: (port: number) => Promise<boolean>
): Promise<number> {
  const claimed = await collectClaimedPorts(projectPath, run)
  for (let offset = 0; offset < MAX_PORT_SCAN; offset++) {
    const candidate = BASE_PORT + offset
    if (claimed.has(candidate)) continue
    if (await isPortFree(candidate)) return candidate
  }
  throw new Error(`No free PostgreSQL port found in range ${BASE_PORT}-${BASE_PORT + MAX_PORT_SCAN - 1}`)
}

function renderComposeYaml(projectKey: string, port: number): string {
  const volumeName = `${projectKey}_db-data`
  return [
    "services:",
    "  db:",
    "    image: postgres:17",
    "    restart: unless-stopped",
    "    env_file:",
    "      - .env.db",
    "    ports:",
    `      - "127.0.0.1:${port}:5432"`,
    "    volumes:",
    `      - ${volumeName}:/var/lib/postgresql/data`,
    "",
    "volumes:",
    `  ${volumeName}:`,
    "",
  ].join("\n")
}

function escapeSqlLiteral(value: string): string {
  return value.replace(/'/g, "''")
}

function buildProvisionSql(db: string, devPassword: string, testerPassword: string): string {
  const devRole = db
  const testerRole = `${db}_tester`
  const devDb = `${db}_dev`
  const testDb = `${db}_test`
  const shadowDb = `${db}_shadow`

  return [
    "DO $$",
    "BEGIN",
    `  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${escapeSqlLiteral(devRole)}') THEN`,
    `    CREATE ROLE "${devRole}" LOGIN PASSWORD '${escapeSqlLiteral(devPassword)}';`,
    "  ELSE",
    `    ALTER ROLE "${devRole}" WITH LOGIN PASSWORD '${escapeSqlLiteral(devPassword)}';`,
    "  END IF;",
    `  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${escapeSqlLiteral(testerRole)}') THEN`,
    `    CREATE ROLE "${testerRole}" LOGIN PASSWORD '${escapeSqlLiteral(testerPassword)}';`,
    "  ELSE",
    `    ALTER ROLE "${testerRole}" WITH LOGIN PASSWORD '${escapeSqlLiteral(testerPassword)}';`,
    "  END IF;",
    "END $$;",
    "",
    `SELECT 'CREATE DATABASE "${devDb}" OWNER "${devRole}"'`,
    `WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = '${escapeSqlLiteral(devDb)}')\\gexec`,
    "",
    `SELECT 'CREATE DATABASE "${testDb}" OWNER "${testerRole}"'`,
    `WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = '${escapeSqlLiteral(testDb)}')\\gexec`,
    "",
    `SELECT 'CREATE DATABASE "${shadowDb}" OWNER "${testerRole}"'`,
    `WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = '${escapeSqlLiteral(shadowDb)}')\\gexec`,
    "",
    `ALTER DATABASE "${devDb}" OWNER TO "${devRole}";`,
    `ALTER DATABASE "${testDb}" OWNER TO "${testerRole}";`,
    `ALTER DATABASE "${shadowDb}" OWNER TO "${testerRole}";`,
    "",
    `REVOKE CONNECT ON DATABASE "${devDb}" FROM PUBLIC;`,
    `GRANT CONNECT ON DATABASE "${devDb}" TO "${devRole}";`,
    "",
    `REVOKE CONNECT ON DATABASE "${testDb}" FROM PUBLIC;`,
    `GRANT CONNECT ON DATABASE "${testDb}" TO "${testerRole}";`,
    "",
    `REVOKE CONNECT ON DATABASE "${shadowDb}" FROM PUBLIC;`,
    `GRANT CONNECT ON DATABASE "${shadowDb}" TO "${testerRole}";`,
    "",
  ].join("\n")
}

function redactSecrets(text: string, secrets: string[]): string {
  let out = text
  for (const s of secrets) {
    if (s) out = out.split(s).join("[REDACTED]")
  }
  return out
}

/**
 * Idempotently provisions a dedicated Postgres 17 Docker Compose container,
 * `.env.db`, roles, and `_dev` / `_test` / `_shadow` databases for a project.
 */
export async function provisionProjectDb(input: {
  key: string
  projectPath: string
  run: HostCommandRunner
  isPortFree?: (port: number) => Promise<boolean>
}): Promise<ProjectDb> {
  const db = dbKey(input.key)
  const isPortFree = input.isPortFree ?? defaultIsPortFree
  const composeFile = path.join(input.projectPath, "docker-compose.db.yml")
  const composeProject = `${input.key}-db`

  const { postgresPassword, devPassword, testerPassword } = await ensureEnvDb(
    input.projectPath,
    db,
    input.run
  )
  const secrets = [postgresPassword, devPassword, testerPassword]

  let port: number | null = null
  try {
    const existingCompose = await fs.readFile(composeFile, "utf8")
    port = parseComposePort(existingCompose)
    if (port === null) {
      throw new Error(`Existing ${composeFile} does not contain a valid 127.0.0.1:<port>:5432 mapping`)
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err
    port = await allocatePort(input.projectPath, input.run, isPortFree)
    await fs.writeFile(composeFile, renderComposeYaml(input.key, port), "utf8")
  }

  const up = await input.run(
    "docker",
    ["compose", "-f", composeFile, "-p", composeProject, "up", "-d"],
    { cwd: input.projectPath }
  )
  if (up.exitCode !== 0) {
    throw new Error(
      `docker compose up failed for ${composeProject} (exit ${up.exitCode}): ${redactSecrets(up.stderr.trim(), secrets)}`
    )
  }

  let ready = false
  for (let i = 0; i < PG_ISREADY_TRIES; i++) {
    const check = await input.run(
      "docker",
      ["compose", "-f", composeFile, "-p", composeProject, "exec", "-T", "db", "pg_isready", "-U", "postgres"],
      { cwd: input.projectPath }
    )
    if (check.exitCode === 0) {
      ready = true
      break
    }
    if (i < PG_ISREADY_TRIES - 1) {
      await new Promise((resolve) => setTimeout(resolve, PG_ISREADY_DELAY_MS))
    }
  }
  if (!ready) {
    throw new Error(`Postgres container '${composeProject}' did not become ready after ${PG_ISREADY_TRIES} attempts`)
  }

  const sql = buildProvisionSql(db, devPassword, testerPassword)
  const psql = await input.run(
    "docker",
    [
      "compose",
      "-f",
      composeFile,
      "-p",
      composeProject,
      "exec",
      "-T",
      "db",
      "psql",
      "-U",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { cwd: input.projectPath, input: sql }
  )
  if (psql.exitCode !== 0) {
    throw new Error(
      `psql provisioning failed for ${composeProject} (exit ${psql.exitCode}): ${redactSecrets(psql.stderr.trim(), secrets)}`
    )
  }

  const encDev = encodeURIComponent(devPassword)
  const encTester = encodeURIComponent(testerPassword)
  return {
    key: input.key,
    port,
    composeFile,
    urls: {
      dev: `postgresql://${db}:${encDev}@127.0.0.1:${port}/${db}_dev`,
      test: `postgresql://${db}_tester:${encTester}@127.0.0.1:${port}/${db}_test`,
      shadow: `postgresql://${db}_tester:${encTester}@127.0.0.1:${port}/${db}_shadow`,
    },
  }
}
