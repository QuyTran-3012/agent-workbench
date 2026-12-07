import { afterEach, describe, expect, it, vi } from "vitest"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import type { ProjectDb } from "./db-provision"
import { findDestructive, syncDevDb } from "./dev-db-sync"
import type { HostCommandRunner } from "./process"
import type { PrismaRunner } from "./dev-db-sync"

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ai-office-dev-sync-"))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    await fs.rm(dir, { recursive: true, force: true })
  }
})

function makeProjectDb(projectPath: string): ProjectDb {
  return {
    key: "mekong-contractors",
    port: 5434,
    composeFile: path.join(projectPath, "docker-compose.db.yml"),
    urls: {
      dev: "postgresql://mekong_contractors:devpass@127.0.0.1:5434/mekong_contractors_dev",
      test: "postgresql://mekong_contractors_tester:testpass@127.0.0.1:5434/mekong_contractors_test",
      shadow: "postgresql://mekong_contractors_tester:testpass@127.0.0.1:5434/mekong_contractors_shadow",
    },
  }
}

async function seedSchema(appDir: string): Promise<void> {
  await fs.mkdir(path.join(appDir, "prisma"), { recursive: true })
  await fs.writeFile(path.join(appDir, "prisma", "schema.prisma"), "", "utf8")
}

async function writeMigration(appDir: string, name: string, sql: string): Promise<void> {
  const dir = path.join(appDir, "prisma", "migrations", name)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, "migration.sql"), sql, "utf8")
}

interface RecordedCall {
  binary: string
  args: string[]
  cwd: string
  input?: string
  env?: Record<string, string>
}

function createFakeRunner(opts?: {
  statusOutput?: string
  statusExitCode?: number
  dumpStdout?: string
  deployExitCode?: number
  deployStderr?: string
  restoreExitCode?: number
}) {
  const calls: RecordedCall[] = []
  const prismaCalls: RecordedCall[] = []
  const runPrisma: PrismaRunner = vi.fn(async (args, o) => {
    prismaCalls.push({ binary: "prisma", args, cwd: o.cwd, env: o.env })
    if (args[0] === "migrate" && args[1] === "status") {
      return {
        exitCode: opts?.statusExitCode ?? 0,
        stdout: opts?.statusOutput ?? "Database schema is up to date!\n",
        stderr: "",
        durationMs: 1,
        timedOut: false,
      }
    }
    return {
      exitCode: opts?.deployExitCode ?? 0,
      stdout: "",
      stderr: opts?.deployStderr ?? "",
      durationMs: 1,
      timedOut: false,
    }
  })
  const run: HostCommandRunner = vi.fn(async (binary, args, runOpts) => {
    const extra = runOpts as { cwd: string; input?: string; env?: Record<string, string> }
    calls.push({
      binary,
      args,
      cwd: extra.cwd,
      input: extra.input,
      env: extra.env,
    })

    if (binary === "docker" && args.includes("pg_dump")) {
      return {
        exitCode: 0,
        stdout: opts?.dumpStdout ?? "-- PostgreSQL database dump",
        stderr: "",
        durationMs: 1,
        timedOut: false,
      }
    }

    if (binary === "docker" && args.includes("psql")) {
      return {
        exitCode: opts?.restoreExitCode ?? 0,
        stdout: "",
        stderr: "",
        durationMs: 1,
        timedOut: false,
      }
    }

    return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
  }) as unknown as HostCommandRunner

  return { run, runPrisma, calls, prismaCalls }
}

describe("findDestructive", () => {
  it("findDestructive flags DROP TABLE, DROP COLUMN, TRUNCATE, DELETE FROM, ALTER COLUMN TYPE, case-insensitive; ignores CREATE TABLE", () => {
    const sql = [
      'CREATE TABLE "Safe" ("id" TEXT PRIMARY KEY);',
      'drop table "OldUsers";',
      'ALTER TABLE "Project" drop column "legacy_note";',
      'truncate table "AuditLog";',
      'delete from "Session" WHERE expired = true;',
      'alter table "Invoice" alter column "amount" type BIGINT;',
      '-- DROP TABLE "CommentedOut";',
    ].join("\n")

    const hits = findDestructive(sql)
    expect(hits).toHaveLength(5)
    expect(hits[0]).toContain("drop table")
    expect(hits[1]).toContain("drop column")
    expect(hits[2]).toContain("truncate table")
    expect(hits[3]).toContain("delete from")
    expect(hits[4]).toContain("type BIGINT")
  })
})

describe("syncDevDb", () => {
  it("up-to-date when status lists nothing pending", async () => {
    const root = await makeTempDir()
    const appDir = path.join(root, "app")
    await seedSchema(appDir)
    await fs.mkdir(appDir, { recursive: true })
    const db = makeProjectDb(root)
    const { run, runPrisma, calls, prismaCalls } = createFakeRunner({
      statusOutput: "Database schema is up to date!\n",
      statusExitCode: 0,
    })

    const result = await syncDevDb({
      db,
      appDirInMain: appDir,
      storageRoot: path.join(root, "storage"),
      approvedMigrations: [],
      run,
      runPrisma,
    })

    expect(result).toEqual({ kind: "up-to-date" })
    expect(calls).toHaveLength(0)
    expect(prismaCalls).toHaveLength(1)
    expect(prismaCalls[0]?.args).toEqual(["migrate", "status"])
    expect(prismaCalls[0]?.env).toEqual({ DATABASE_URL: db.urls.dev })
  })

  it("needs approval before dumping when destructive and not approved", async () => {
    const root = await makeTempDir()
    const appDir = path.join(root, "app")
    await seedSchema(appDir)
    const storageRoot = path.join(root, "storage")
    await writeMigration(appDir, "202611260001_drop_old", 'DROP TABLE "OldThing";\n')
    const db = makeProjectDb(root)
    const { run, runPrisma, calls, prismaCalls } = createFakeRunner({
      statusExitCode: 1,
      statusOutput: [
        "1 migration found in prisma/migrations",
        "",
        "Following migration(s) have not yet been applied:",
        "202611260001_drop_old",
        "",
        "To apply the migrations, run prisma migrate deploy.",
      ].join("\n"),
    })

    const result = await syncDevDb({
      db,
      appDirInMain: appDir,
      storageRoot,
      approvedMigrations: [],
      run,
      runPrisma,
    })

    expect(result).toEqual({
      kind: "needs-approval",
      migrations: [{ name: "202611260001_drop_old", statements: ['DROP TABLE "OldThing"'] }],
    })
    expect(calls.some((c) => c.args.includes("pg_dump"))).toBe(false)
    expect(prismaCalls.some((c) => c.args.includes("deploy"))).toBe(false)
  })

  it("approved destructive migration deploys", async () => {
    const root = await makeTempDir()
    const appDir = path.join(root, "app")
    await seedSchema(appDir)
    const storageRoot = path.join(root, "storage")
    await writeMigration(appDir, "202611260001_drop_old", 'DROP TABLE "OldThing";\n')
    const db = makeProjectDb(root)
    const { run, runPrisma, calls, prismaCalls } = createFakeRunner({
      statusExitCode: 1,
      statusOutput: [
        "Following migration(s) have not yet been applied:",
        "202611260001_drop_old",
      ].join("\n"),
    })

    const result = await syncDevDb({
      db,
      appDirInMain: appDir,
      storageRoot,
      approvedMigrations: ["202611260001_drop_old"],
      run,
      runPrisma,
    })

    expect(result.kind).toBe("deployed")
    if (result.kind === "deployed") {
      expect(result.migrations).toEqual(["202611260001_drop_old"])
      expect(result.dump).toContain("db-dumps")
      const dumped = await fs.readFile(result.dump, "utf8")
      expect(dumped).toBe("-- PostgreSQL database dump")
    }
    expect(calls.some((c) => c.args.includes("pg_dump"))).toBe(true)
    expect(prismaCalls.some((c) => c.args.includes("deploy"))).toBe(true)
  })

  it("dumps before deploy and keeps newest 5", async () => {
    const root = await makeTempDir()
    const appDir = path.join(root, "app")
    await seedSchema(appDir)
    const storageRoot = path.join(root, "storage")
    const db = makeProjectDb(root)
    const dumpDir = path.join(storageRoot, "db-dumps", db.key)
    await fs.mkdir(dumpDir, { recursive: true })

    for (let i = 1; i <= 5; i++) {
      const oldPath = path.join(dumpDir, `2026-01-0${i}T00-00-00-000Z.sql`)
      await fs.writeFile(oldPath, `old-${i}`, "utf8")
      const t = new Date(Date.UTC(2026, 0, i))
      await fs.utimes(oldPath, t, t)
    }

    await writeMigration(appDir, "202611260002_add_col", 'ALTER TABLE "User" ADD COLUMN "bio" TEXT;\n')
    const { run, runPrisma } = createFakeRunner({
      statusExitCode: 1,
      statusOutput: [
        "Following migration(s) have not yet been applied:",
        "202611260002_add_col",
      ].join("\n"),
    })

    const result = await syncDevDb({
      db,
      appDirInMain: appDir,
      storageRoot,
      approvedMigrations: [],
      run,
      runPrisma,
    })

    expect(result.kind).toBe("deployed")
    const remaining = (await fs.readdir(dumpDir)).sort()
    expect(remaining).toHaveLength(5)
    expect(remaining).not.toContain("2026-01-01T00-00-00-000Z.sql")
  })

  it("restores from dump when deploy fails", async () => {
    const root = await makeTempDir()
    const appDir = path.join(root, "app")
    await seedSchema(appDir)
    const storageRoot = path.join(root, "storage")
    const db = makeProjectDb(root)
    await writeMigration(appDir, "202611260003_bad", 'CREATE TABLE "Broken" ("id" TEXT);\n')

    const { run, runPrisma, calls } = createFakeRunner({
      statusExitCode: 1,
      statusOutput: [
        "Following migration(s) have not yet been applied:",
        "202611260003_bad",
      ].join("\n"),
      dumpStdout: "DUMP-BYTES-FOR-RESTORE",
      deployExitCode: 1,
      deployStderr: `Migration failed using ${db.urls.dev}`,
    })

    const result = await syncDevDb({
      db,
      appDirInMain: appDir,
      storageRoot,
      approvedMigrations: [],
      run,
      runPrisma,
    })

    expect(result.kind).toBe("restored")
    if (result.kind === "restored") {
      expect(result.error).toContain("Migration failed")
      expect(result.error).not.toContain("devpass")
      expect(result.error).toContain("[REDACTED]")
    }

    const restoreCall = calls.find((c) => c.args.includes("psql"))
    expect(restoreCall).toBeDefined()
    expect(restoreCall?.args).toEqual([
      "compose",
      "-f",
      db.composeFile,
      "-p",
      "mekong-contractors-db",
      "exec",
      "-T",
      "db",
      "psql",
      "-U",
      "mekong_contractors",
      "-d",
      "mekong_contractors_dev",
      "-v",
      "ON_ERROR_STOP=1",
    ])
    expect(restoreCall?.input).toBe("DUMP-BYTES-FOR-RESTORE")
  })

  it("dumps as plain SQL and keeps non-ASCII text intact", async () => {
    const root = await makeTempDir()
    const appDir = path.join(root, "app")
    await seedSchema(appDir)
    const storageRoot = path.join(root, "storage")
    const db = makeProjectDb(root)
    await writeMigration(appDir, "202611260004_ok", 'CREATE TABLE "Ok" ("id" TEXT);\n')
    const { run, runPrisma, calls } = createFakeRunner({
      statusExitCode: 1,
      statusOutput: ["Following migration(s) have not yet been applied:", "202611260004_ok"].join("\n"),
      dumpStdout: "INSERT INTO t VALUES ('Nguyễn Văn A');\n",
    })

    const result = await syncDevDb({ db, appDirInMain: appDir, storageRoot, approvedMigrations: [], run, runPrisma })

    expect(result.kind).toBe("deployed")
    const dumpCall = calls.find((c) => c.args.includes("pg_dump"))
    expect(dumpCall?.args).toContain("--clean")
    expect(dumpCall?.args).not.toContain("-Fc")
    if (result.kind === "deployed") {
      expect(await fs.readFile(result.dump, "utf8")).toBe("INSERT INTO t VALUES ('Nguyễn Văn A');\n")
    }
  })

  it("is up to date without touching prisma when main has no prisma schema yet", async () => {
    const root = await makeTempDir()
    const appDir = path.join(root, "app-not-merged")
    const db = makeProjectDb(root)
    const { run, runPrisma, calls, prismaCalls } = createFakeRunner()

    const result = await syncDevDb({ db, appDirInMain: appDir, storageRoot: path.join(root, "storage"), approvedMigrations: [], run, runPrisma })

    expect(result).toEqual({ kind: "up-to-date" })
    expect(prismaCalls).toHaveLength(0)
    expect(calls).toHaveLength(0)
  })
})
