import "server-only"

import * as fs from "node:fs"
import * as path from "node:path"
import { Prisma, type PrismaClient } from "@/generated/prisma/client"
import { verifyTargetDatabase } from "@/server/verify-target-database"
import { DEFAULT_ARTIFACTS_ROOT, computeSha256 } from "./artifacts"

export { verifyTargetDatabase }

export class BackupHashMismatchError extends Error {
  constructor(
    public readonly target: string,
    public readonly expectedSha256: string,
    public readonly actualSha256: string
  ) {
    super(
      `Backup SHA256 mismatch for '${target}': expected '${expectedSha256}', got '${actualSha256}'`
    )
    this.name = "BackupHashMismatchError"
  }
}

/**
 * All AiOfficeClone models ordered strictly by foreign key dependencies (parent before child).
 */
export const BACKUP_TABLES = [
  "AiOfficeCloneProject",
  "AiOfficeCloneRequest",
  "AiOfficeClonePlan",
  "AiOfficeCloneTask",
  "AiOfficeCloneTaskDependency",
  "AiOfficeCloneTaskRun",
  "AiOfficeCloneAgentRun",
  "AiOfficeCloneEvent",
  "AiOfficeCloneHandoff",
  "AiOfficeCloneRelease",
  "AiOfficeCloneDeployment",
  "AiOfficeCloneApproval",
  "AiOfficeCloneArtifact",
  "AiOfficeCloneAuditLog",
  "AiOfficeCloneCliCheck",
  "AiOfficeCloneAgentProfile",
  "AiOfficeCloneSkillRegistry",
  "AiOfficeCloneTelegramCallback",
] as const

export type BackupTableName = (typeof BACKUP_TABLES)[number]

export interface ModelFieldTypes {
  dateTimes: readonly string[]
  bigInts: readonly string[]
  nullableJsons: readonly string[]
}

/**
 * Field type mapping for every backed-up model.
 * Used during restore to accurately deserialize stringified types:
 * - DateTime strings -> Date objects
 * - BigInt strings -> BigInt values
 * - Nullable Json null -> Prisma.DbNull
 */
export const BACKUP_MODEL_TYPES: Record<BackupTableName, ModelFieldTypes> = {
  AiOfficeCloneProject: {
    dateTimes: ["createdAt", "updatedAt"],
    bigInts: [],
    nullableJsons: ["deployConfig"],
  },
  AiOfficeCloneRequest: {
    dateTimes: ["createdAt", "updatedAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeClonePlan: {
    dateTimes: ["createdAt", "updatedAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneTask: {
    dateTimes: ["createdAt", "updatedAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneTaskDependency: {
    dateTimes: ["createdAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneTaskRun: {
    dateTimes: ["startedAt", "endedAt", "createdAt", "updatedAt"],
    bigInts: [],
    nullableJsons: ["profileSnapshot", "policySnapshot"],
  },
  AiOfficeCloneAgentRun: {
    dateTimes: ["heartbeatAt", "startedAt", "endedAt", "createdAt", "updatedAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneEvent: {
    dateTimes: ["createdAt"],
    bigInts: ["id"],
    nullableJsons: [],
  },
  AiOfficeCloneHandoff: {
    dateTimes: ["validatedAt", "createdAt", "updatedAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneRelease: {
    dateTimes: ["createdAt", "updatedAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneDeployment: {
    dateTimes: ["startedAt", "endedAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneApproval: {
    dateTimes: ["createdAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneArtifact: {
    dateTimes: ["createdAt", "updatedAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneAuditLog: {
    dateTimes: ["createdAt"],
    bigInts: [],
    nullableJsons: ["before", "after"],
  },
  AiOfficeCloneCliCheck: {
    dateTimes: ["checkedAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneAgentProfile: {
    dateTimes: ["createdAt", "updatedAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneSkillRegistry: {
    dateTimes: ["createdAt", "updatedAt"],
    bigInts: [],
    nullableJsons: [],
  },
  AiOfficeCloneTelegramCallback: {
    dateTimes: ["expiresAt", "usedAt", "createdAt"],
    bigInts: [],
    nullableJsons: ["payload"],
  },
}

export function parseRowForRestore(
  tableName: BackupTableName,
  row: Record<string, unknown>
): Record<string, unknown> {
  const types = BACKUP_MODEL_TYPES[tableName]
  const parsed = { ...row }
  if (!types) return parsed

  for (const dtField of types.dateTimes) {
    if (parsed[dtField] !== undefined && parsed[dtField] !== null) {
      parsed[dtField] = new Date(parsed[dtField] as string | number)
    }
  }

  for (const biField of types.bigInts) {
    if (parsed[biField] !== undefined && parsed[biField] !== null) {
      parsed[biField] = BigInt(String(parsed[biField]))
    }
  }

  for (const jsonField of types.nullableJsons) {
    if (parsed[jsonField] === null) {
      parsed[jsonField] = Prisma.DbNull
    }
  }

  return parsed
}

export interface BackupTableManifest {
  name: BackupTableName
  rows: number
  sha256: string
}

export interface BackupArtifactManifest {
  path: string
  sha256: string
}

export interface BackupManifest {
  createdAt: string
  latestMigration: string
  tables: BackupTableManifest[]
  artifacts: BackupArtifactManifest[]
}

export interface CreateBackupOptions {
  outDir: string
  artifactsRoot?: string
}

export interface RestoreBackupOptions {
  databaseUrl: string
  artifactsRoot?: string
}

function getDelegateName(modelName: BackupTableName): string {
  return modelName.charAt(0).toLowerCase() + modelName.slice(1)
}

function jsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value === "bigint") {
    return value.toString()
  }
  return value
}

async function collectFilesRecursively(dir: string, baseDir: string): Promise<string[]> {
  const results: string[] = []
  if (!fs.existsSync(dir)) return results

  const entries = await fs.promises.readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...(await collectFilesRecursively(fullPath, baseDir)))
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, fullPath).replace(/\\/g, "/"))
    }
  }
  return results
}

/**
 * Creates a consistent backup of all AiOfficeClone tables and artifact files.
 * Uses a single database transaction with RepeatableRead isolation.
 */
export async function createBackup(
  db: PrismaClient,
  options: CreateBackupOptions
): Promise<BackupManifest> {
  const outDir = options.outDir
  const artifactsRoot = options.artifactsRoot ?? DEFAULT_ARTIFACTS_ROOT

  const tablesDir = path.join(outDir, "tables")
  const artifactsOutDir = path.join(outDir, "artifacts")
  await fs.promises.mkdir(tablesDir, { recursive: true })
  await fs.promises.mkdir(artifactsOutDir, { recursive: true })

  const tableManifests: BackupTableManifest[] = []
  let latestMigration = "none"

  await db.$transaction(
    async (tx) => {
      // 1. Fetch latest migration if available
      try {
        const rawMigrations = await (
          tx as unknown as {
            $queryRawUnsafe: (sql: string) => Promise<Array<{ migration_name: string }>>
          }
        ).$queryRawUnsafe(
          'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1'
        )
        if (rawMigrations && rawMigrations.length > 0 && rawMigrations[0].migration_name) {
          latestMigration = rawMigrations[0].migration_name
        }
      } catch {
        latestMigration = "none"
      }

      // 2. Export each table to JSONL
      for (const tableName of BACKUP_TABLES) {
        const delegate = getDelegateName(tableName)
        const client = (tx as unknown as Record<string, { findMany: () => Promise<unknown[]> }>)[delegate]

        const rows = client ? await client.findMany() : []
        const lines = rows.map((row) => JSON.stringify(row, jsonReplacer) + "\n").join("")
        const sha256 = computeSha256(lines)

        const filePath = path.join(tablesDir, `${tableName}.jsonl`)
        await fs.promises.writeFile(filePath, lines, "utf8")

        tableManifests.push({
          name: tableName,
          rows: rows.length,
          sha256,
        })
      }
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    }
  )

  // 3. Export artifacts
  const artifactManifests: BackupArtifactManifest[] = []
  if (fs.existsSync(artifactsRoot)) {
    const relativeFiles = await collectFilesRecursively(artifactsRoot, artifactsRoot)
    for (const relFile of relativeFiles) {
      const srcFile = path.join(artifactsRoot, relFile)
      const dstFile = path.join(artifactsOutDir, relFile)
      await fs.promises.mkdir(path.dirname(dstFile), { recursive: true })
      await fs.promises.copyFile(srcFile, dstFile)

      const fileBuf = await fs.promises.readFile(dstFile)
      const sha256 = computeSha256(fileBuf)
      artifactManifests.push({
        path: relFile,
        sha256,
      })
    }
  }

  const manifest: BackupManifest = {
    createdAt: new Date().toISOString(),
    latestMigration,
    tables: tableManifests,
    artifacts: artifactManifests,
  }

  await fs.promises.writeFile(
    path.join(outDir, "manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  )

  return manifest
}

/**
 * Restores a backup created by createBackup into the target database.
 * Strictly verifies target database name is 'personal_workspace_test'.
 * Requires options.databaseUrl to be explicitly specified (no fallback to process.env.DATABASE_URL).
 * Verifies all sha256 checksums (tables + artifacts) BEFORE applying any database mutations.
 * Executes table deletion (reverse FK) and insertion (forward FK with createMany) inside a single transaction.
 */
export async function restoreBackup(
  db: PrismaClient,
  dir: string,
  options?: RestoreBackupOptions
): Promise<void> {
  const dbUrl = options?.databaseUrl
  if (!dbUrl) {
    throw new Error(
      "Target database URL must be explicitly provided in options.databaseUrl. Refusing to fallback to process.env.DATABASE_URL."
    )
  }

  // Refuse if database is not personal_workspace_test
  verifyTargetDatabase(dbUrl, "personal_workspace_test")

  const manifestPath = path.join(dir, "manifest.json")
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Manifest not found at '${manifestPath}'`)
  }

  const manifest: BackupManifest = JSON.parse(
    await fs.promises.readFile(manifestPath, "utf8")
  )

  // 1. Verify all table file checksums BEFORE touching the database
  const tableData: Map<BackupTableName, unknown[]> = new Map()
  for (const tableEntry of manifest.tables) {
    const tableFilePath = path.join(dir, "tables", `${tableEntry.name}.jsonl`)
    if (!fs.existsSync(tableFilePath)) {
      throw new Error(`Missing table backup file: '${tableFilePath}'`)
    }
    const content = await fs.promises.readFile(tableFilePath, "utf8")
    const actualSha256 = computeSha256(content)
    if (actualSha256 !== tableEntry.sha256) {
      throw new BackupHashMismatchError(
        tableEntry.name,
        tableEntry.sha256,
        actualSha256
      )
    }

    const rows = content
      .split("\n")
      .filter((line) => line.trim().length > 0)
      .map((line) => JSON.parse(line))
    tableData.set(tableEntry.name, rows)
  }

  // 2. Verify all artifact file checksums BEFORE touching the database
  for (const art of manifest.artifacts) {
    const artFilePath = path.join(dir, "artifacts", art.path)
    if (!fs.existsSync(artFilePath)) {
      throw new Error(`Missing artifact file in backup: '${artFilePath}'`)
    }
    const buf = await fs.promises.readFile(artFilePath)
    const actualSha = computeSha256(buf)
    if (actualSha !== art.sha256) {
      throw new BackupHashMismatchError(art.path, art.sha256, actualSha)
    }
  }

  // The URL check above says nothing about where `db` is connected; check the live connection.
  const [{ current_database: connectedDb }] = await db.$queryRaw<{ current_database: string }[]>`SELECT current_database()`
  if (connectedDb !== "personal_workspace_test") {
    throw new Error(
      `TARGET_DB_MISMATCH: client is connected to '${connectedDb}', expected 'personal_workspace_test'. Refusing to restore.`
    )
  }

  // 3. Database restore inside a single transaction
  await db.$transaction(async (tx) => {
    // Delete in reverse FK order (children before parents)
    const reverseOrder = [...BACKUP_TABLES].reverse()
    for (const tableName of reverseOrder) {
      const delegate = getDelegateName(tableName)
      const client = (tx as unknown as Record<string, { deleteMany?: () => Promise<unknown> }>)[delegate]
      if (client?.deleteMany) {
        await client.deleteMany()
      }
    }

    // Insert in forward FK order (parents before children) using createMany where possible
    for (const tableName of BACKUP_TABLES) {
      const delegate = getDelegateName(tableName)
      const client = (
        tx as unknown as Record<
          string,
          {
            createMany?: (arg: { data: unknown[] }) => Promise<unknown>
            create?: (arg: { data: unknown }) => Promise<unknown>
          }
        >
      )[delegate]

      const rawRows = tableData.get(tableName) ?? []
      const parsedRows = rawRows.map((r) =>
        parseRowForRestore(tableName, r as Record<string, unknown>)
      )

      if (parsedRows.length > 0) {
        if (client?.createMany) {
          await client.createMany({ data: parsedRows })
        } else if (client?.create) {
          for (const row of parsedRows) {
            await client.create({ data: row })
          }
        }
      }
    }
  })

  // 4. Restore artifacts if destination artifactsRoot is specified
  const targetArtifactsRoot = options?.artifactsRoot ?? DEFAULT_ARTIFACTS_ROOT
  if (manifest.artifacts.length > 0) {
    for (const art of manifest.artifacts) {
      const srcPath = path.join(dir, "artifacts", art.path)
      const dstPath = path.join(targetArtifactsRoot, art.path)
      await fs.promises.mkdir(path.dirname(dstPath), { recursive: true })
      await fs.promises.copyFile(srcPath, dstPath)
    }
  }
}
