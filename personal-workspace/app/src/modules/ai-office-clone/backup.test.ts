import { afterAll, describe, expect, it, vi } from "vitest"
import * as fs from "node:fs"
import * as path from "node:path"
import * as os from "node:os"
import { randomUUID } from "node:crypto"
import {
  BACKUP_TABLES,
  BACKUP_MODEL_TYPES,
  parseRowForRestore,
  createBackup,
  restoreBackup,
  BackupHashMismatchError,
} from "./backup"
import { Prisma, type PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"

const hasTestDb = Boolean(process.env.DATABASE_URL_TEST)

describe("backup module unit tests", () => {
  it("BACKUP_TABLES lists all AiOfficeClone models in foreign key dependency order", () => {
    expect(BACKUP_TABLES).toBeDefined()
    expect(BACKUP_TABLES.length).toBeGreaterThanOrEqual(18)
    expect(BACKUP_MODEL_TYPES.AiOfficeCloneProject).toBeDefined()
    expect(BACKUP_MODEL_TYPES.AiOfficeCloneEvent.bigInts).toContain("id")

    // Project must precede Request, Task, Event, AgentProfile
    const projectIdx = BACKUP_TABLES.indexOf("AiOfficeCloneProject")
    const requestIdx = BACKUP_TABLES.indexOf("AiOfficeCloneRequest")
    const planIdx = BACKUP_TABLES.indexOf("AiOfficeClonePlan")
    const taskIdx = BACKUP_TABLES.indexOf("AiOfficeCloneTask")
    const taskRunIdx = BACKUP_TABLES.indexOf("AiOfficeCloneTaskRun")
    const agentRunIdx = BACKUP_TABLES.indexOf("AiOfficeCloneAgentRun")
    const releaseIdx = BACKUP_TABLES.indexOf("AiOfficeCloneRelease")
    const deploymentIdx = BACKUP_TABLES.indexOf("AiOfficeCloneDeployment")

    expect(projectIdx).toBeGreaterThanOrEqual(0)
    expect(projectIdx).toBeLessThan(requestIdx)
    expect(requestIdx).toBeLessThan(planIdx)
    expect(planIdx).toBeLessThan(taskIdx)
    expect(taskIdx).toBeLessThan(taskRunIdx)
    expect(taskRunIdx).toBeLessThan(agentRunIdx)
    expect(taskIdx).toBeLessThan(releaseIdx)
    expect(releaseIdx).toBeLessThan(deploymentIdx)
  })

  it("parseRowForRestore correctly handles DateTimes, BigInts, and nullable Json nulls", () => {
    const rawProject = {
      id: "p-1",
      createdAt: "2026-11-18T10:00:00.000Z",
      updatedAt: "2026-11-18T11:00:00.000Z",
      deployConfig: null,
    }
    const parsedProject = parseRowForRestore("AiOfficeCloneProject", rawProject)
    expect(parsedProject.createdAt).toBeInstanceOf(Date)
    expect((parsedProject.createdAt as Date).toISOString()).toBe("2026-11-18T10:00:00.000Z")
    expect(parsedProject.deployConfig).toBe(Prisma.DbNull)

    const rawEvent = {
      id: "12345678901234",
      createdAt: "2026-11-18T12:00:00.000Z",
      type: "task.created",
    }
    const parsedEvent = parseRowForRestore("AiOfficeCloneEvent", rawEvent)
    expect(parsedEvent.id).toBe(BigInt("12345678901234"))
    expect(typeof parsedEvent.id).toBe("bigint")
    expect(parsedEvent.createdAt).toBeInstanceOf(Date)
  })

  it("restore refuses a database other than personal_workspace_test", async () => {
    const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "backup-test-"))
    try {
      const dummyDb = {} as PrismaClient
      await expect(
        restoreBackup(dummyDb, tmpDir, {
          databaseUrl: "postgresql://postgres:postgres@localhost:5432/personal_workspace_prod",
        })
      ).rejects.toThrow(/TARGET_DB_MISMATCH/)

      await expect(
        restoreBackup(dummyDb, tmpDir, {
          databaseUrl: "postgresql://postgres:postgres@localhost:5432/personal_workspace",
        })
      ).rejects.toThrow(/TARGET_DB_MISMATCH/)
    } finally {
      await fs.promises.rm(tmpDir, { recursive: true, force: true })
    }
  })

  it("restore refuses when databaseUrl is not explicitly provided in options", async () => {
    const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "backup-missing-url-"))
    try {
      const dummyDb = {} as PrismaClient
      // @ts-expect-error testing missing databaseUrl
      await expect(restoreBackup(dummyDb, tmpDir, {})).rejects.toThrow(
        /target database url must be explicitly provided/i
      )
    } finally {
      await fs.promises.rm(tmpDir, { recursive: true, force: true })
    }
  })

  it("createBackup writes tables and manifest within a RepeatableRead transaction", async () => {
    const outDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "backup-out-"))
    const artifactsRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), "backup-artifacts-"))

    try {
      const dummyArtifactPath = path.join(artifactsRoot, "task-1", "run-1", "out", "summary.md")
      await fs.promises.mkdir(path.dirname(dummyArtifactPath), { recursive: true })
      await fs.promises.writeFile(dummyArtifactPath, "Artifact content", "utf8")

      let isolationLevelPassed = ""
      const fakeTx: Record<string, unknown> = {
        $queryRawUnsafe: vi.fn().mockResolvedValue([{ migration_name: "20261117_init" }]),
      }

      for (const table of BACKUP_TABLES) {
        const delegate = table.charAt(0).toLowerCase() + table.slice(1)
        fakeTx[delegate] = {
          findMany: vi.fn().mockResolvedValue([
            { id: "1", createdAt: new Date("2026-11-17T00:00:00Z"), name: "sample" },
          ]),
        }
      }

      const mockDb = {
        $transaction: vi.fn(async (callback, options) => {
          isolationLevelPassed = options?.isolationLevel
          return callback(fakeTx)
        }),
      } as unknown as PrismaClient

      const manifest = await createBackup(mockDb, {
        outDir,
        artifactsRoot,
      })

      expect(mockDb.$transaction).toHaveBeenCalled()
      expect(isolationLevelPassed).toBe("RepeatableRead")
      expect(manifest.tables).toHaveLength(BACKUP_TABLES.length)
      expect(manifest.latestMigration).toBe("20261117_init")
      expect(manifest.artifacts.length).toBeGreaterThan(0)

      const manifestOnDisk = JSON.parse(
        await fs.promises.readFile(path.join(outDir, "manifest.json"), "utf8")
      )
      expect(manifestOnDisk.tables).toHaveLength(BACKUP_TABLES.length)
      expect(fs.existsSync(path.join(outDir, "tables", "AiOfficeCloneProject.jsonl"))).toBe(true)
    } finally {
      await fs.promises.rm(outDir, { recursive: true, force: true })
      await fs.promises.rm(artifactsRoot, { recursive: true, force: true })
    }
  })

  it("restore detects sha256 mismatch in tables and throws before any database mutation", async () => {
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "backup-tampered-"))
    try {
      const manifest = {
        createdAt: new Date().toISOString(),
        latestMigration: "none",
        tables: [
          {
            name: "AiOfficeCloneProject",
            rows: 1,
            sha256: "0000000000000000000000000000000000000000000000000000000000000000",
          },
        ],
        artifacts: [],
      }
      await fs.promises.writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest), "utf8")
      await fs.promises.mkdir(path.join(dir, "tables"), { recursive: true })
      await fs.promises.writeFile(
        path.join(dir, "tables", "AiOfficeCloneProject.jsonl"),
        '{"id":"p1"}\n',
        "utf8"
      )

      const transactionSpy = vi.fn()
      const dummyDb = {
        $transaction: transactionSpy,
      } as unknown as PrismaClient

      await expect(
        restoreBackup(dummyDb, dir, {
          databaseUrl: "postgresql://postgres:postgres@localhost:5432/personal_workspace_test",
        })
      ).rejects.toThrow(BackupHashMismatchError)

      // Crucial: verify that the database transaction was NEVER entered
      expect(transactionSpy).not.toHaveBeenCalled()
    } finally {
      await fs.promises.rm(dir, { recursive: true, force: true })
    }
  })

  it("tampering a single byte in tables/*.jsonl causes restore to fail before any deletion or insertion", async () => {
    const outDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "backup-byte-tamper-"))
    try {
      // Mock db to produce a valid backup
      const fakeTx: Record<string, unknown> = {
        $queryRawUnsafe: vi.fn().mockResolvedValue([]),
      }
      for (const table of BACKUP_TABLES) {
        const delegate = table.charAt(0).toLowerCase() + table.slice(1)
        fakeTx[delegate] = {
          findMany: vi.fn().mockResolvedValue([
            { id: `test-${table}`, name: "valid" },
          ]),
        }
      }
      const mockDb = {
        $transaction: vi.fn(async (callback) => callback(fakeTx)),
      } as unknown as PrismaClient

      await createBackup(mockDb, { outDir })

      // Tamper with exactly 1 byte in AiOfficeCloneProject.jsonl
      const tableFilePath = path.join(outDir, "tables", "AiOfficeCloneProject.jsonl")
      const originalContent = await fs.promises.readFile(tableFilePath, "utf8")
      const tamperedContent = originalContent.replace("valid", "xalid")
      await fs.promises.writeFile(tableFilePath, tamperedContent, "utf8")

      const dummyRestoreDb = {
        $transaction: vi.fn(),
      } as unknown as PrismaClient

      await expect(
        restoreBackup(dummyRestoreDb, outDir, {
          databaseUrl: "postgresql://postgres:postgres@localhost:5432/personal_workspace_test",
        })
      ).rejects.toThrow(BackupHashMismatchError)

      expect(dummyRestoreDb.$transaction).not.toHaveBeenCalled()
    } finally {
      await fs.promises.rm(outDir, { recursive: true, force: true })
    }
  })

  it("restore refuses when the client is connected to another database than the URL says", async () => {
    const outDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "backup-conn-mismatch-"))
    try {
      const fakeTx: Record<string, unknown> = { $queryRawUnsafe: vi.fn().mockResolvedValue([]) }
      for (const table of BACKUP_TABLES) {
        const delegate = table.charAt(0).toLowerCase() + table.slice(1)
        fakeTx[delegate] = { findMany: vi.fn().mockResolvedValue([]) }
      }
      await createBackup({ $transaction: vi.fn(async (cb) => cb(fakeTx)) } as unknown as PrismaClient, { outDir })

      const devDb = {
        $queryRaw: vi.fn().mockResolvedValue([{ current_database: "personal_workspace" }]),
        $transaction: vi.fn(),
      } as unknown as PrismaClient

      await expect(
        restoreBackup(devDb, outDir, {
          databaseUrl: "postgresql://postgres:postgres@localhost:5432/personal_workspace_test",
        })
      ).rejects.toThrow("TARGET_DB_MISMATCH")
      expect(devDb.$transaction).not.toHaveBeenCalled()
    } finally {
      await fs.promises.rm(outDir, { recursive: true, force: true })
    }
  })
})

describe.skipIf(!hasTestDb)("backup integration (personal_workspace_test)", () => {
  const runSuffix = randomUUID().slice(0, 8)
  const testUserId = `qa-backup-user-${runSuffix}`
  const testProjectId = `qa-backup-proj-${runSuffix}`
  const testRequestId = `qa-backup-req-${runSuffix}`
  const testPlanId = `qa-backup-plan-${runSuffix}`
  const testTaskId = `qa-backup-task-${runSuffix}`
  let tmpBackupDir: string
  let tmpArtifactsDir: string
  let tmpRestoreArtifactsDir: string

  afterAll(async () => {
    // Clean up created integration records
    try {
      await prisma.aiOfficeCloneEvent.deleteMany({ where: { projectId: testProjectId } })
      await prisma.aiOfficeCloneArtifact.deleteMany({ where: { taskId: testTaskId } })
      await prisma.aiOfficeCloneTask.deleteMany({ where: { projectId: testProjectId } })
      await prisma.aiOfficeClonePlan.deleteMany({ where: { requestId: testRequestId } })
      await prisma.aiOfficeCloneRequest.deleteMany({ where: { projectId: testProjectId } })
      await prisma.aiOfficeCloneProject.deleteMany({ where: { id: testProjectId } })
      await prisma.user.deleteMany({ where: { id: testUserId } })
    } catch {
      // ignore
    }

    if (tmpBackupDir) await fs.promises.rm(tmpBackupDir, { recursive: true, force: true })
    if (tmpArtifactsDir) await fs.promises.rm(tmpArtifactsDir, { recursive: true, force: true })
    if (tmpRestoreArtifactsDir) await fs.promises.rm(tmpRestoreArtifactsDir, { recursive: true, force: true })
  })

  it("backup then restore into the test DB round-trips row counts and artifact hashes", async () => {
    tmpBackupDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "backup-it-out-"))
    tmpArtifactsDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "backup-it-art-"))
    tmpRestoreArtifactsDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "backup-it-art-restored-"))

    // 1. Seed sample data covering:
    // - DateTime (createdAt, updatedAt)
    // - BigInt (AiOfficeCloneEvent.id)
    // - Nullable Json null (deployConfig in Project, profileSnapshot in TaskRun)
    await prisma.user.create({
      data: {
        id: testUserId,
        name: "QA Backup User",
        email: `qa-backup-${runSuffix}@example.test`,
        role: "admin",
      },
    })

    const project = await prisma.aiOfficeCloneProject.create({
      data: {
        id: testProjectId,
        key: `backup-key-${runSuffix}`,
        name: "QA Backup Project",
        repoRoot: "/tmp/fake-repo",
        ownerId: testUserId,
        deployConfig: Prisma.DbNull, // Nullable Json with DbNull
      },
    })
    expect(project.deployConfig).toBeNull()

    await prisma.aiOfficeCloneRequest.create({
      data: {
        id: testRequestId,
        projectId: testProjectId,
        title: "QA Backup Request",
        body: "Testing round-trip backup",
        createdBy: testUserId,
      },
    })

    await prisma.aiOfficeClonePlan.create({
      data: {
        id: testPlanId,
        requestId: testRequestId,
        planVersion: 1,
        digest: "1111111111111111111111111111111111111111111111111111111111111111",
      },
    })

    await prisma.aiOfficeCloneTask.create({
      data: {
        id: testTaskId,
        projectId: testProjectId,
        planId: testPlanId,
        key: `TASK-${runSuffix}`,
        title: "Backup Task",
        phase: "planning",
        state: "COMPLETED",
      },
    })

    // BigInt event
    const event = await prisma.aiOfficeCloneEvent.create({
      data: {
        projectId: testProjectId,
        taskId: testTaskId,
        type: "task.completed",
        payload: { success: true },
      },
    })
    expect(typeof event.id).toBe("bigint")

    // Create an artifact file on disk and in database
    const relArtifactPath = `${testTaskId}/RUN-1/stdout.log`
    const diskArtifactPath = path.join(tmpArtifactsDir, relArtifactPath)
    await fs.promises.mkdir(path.dirname(diskArtifactPath), { recursive: true })
    await fs.promises.writeFile(diskArtifactPath, "Integration artifact test content", "utf8")

    await prisma.aiOfficeCloneArtifact.create({
      data: {
        id: `art-${runSuffix}`,
        taskId: testTaskId,
        planId: testPlanId,
        path: relArtifactPath,
        type: "log",
        sha256: "dummy-sha",
      },
    })

    // 2. Perform createBackup
    const manifest = await createBackup(prisma, {
      outDir: tmpBackupDir,
      artifactsRoot: tmpArtifactsDir,
    })

    expect(manifest.tables.length).toBe(BACKUP_TABLES.length)
    expect(manifest.artifacts.length).toBeGreaterThan(0)

    // 3. Delete seeded data from database to prepare for restore test
    await prisma.aiOfficeCloneEvent.deleteMany({ where: { projectId: testProjectId } })
    await prisma.aiOfficeCloneArtifact.deleteMany({ where: { taskId: testTaskId } })
    await prisma.aiOfficeCloneTask.deleteMany({ where: { projectId: testProjectId } })
    await prisma.aiOfficeClonePlan.deleteMany({ where: { requestId: testRequestId } })
    await prisma.aiOfficeCloneRequest.deleteMany({ where: { projectId: testProjectId } })
    await prisma.aiOfficeCloneProject.deleteMany({ where: { id: testProjectId } })

    const countBeforeRestore = await prisma.aiOfficeCloneProject.count({ where: { id: testProjectId } })
    expect(countBeforeRestore).toBe(0)

    // 4. Perform restoreBackup
    await restoreBackup(prisma, tmpBackupDir, {
      databaseUrl: process.env.DATABASE_URL_TEST!,
      artifactsRoot: tmpRestoreArtifactsDir,
    })

    // 5. Verify restored rows and types
    const restoredProject = await prisma.aiOfficeCloneProject.findUnique({ where: { id: testProjectId } })
    expect(restoredProject).not.toBeNull()
    expect(restoredProject?.deployConfig).toBeNull()
    expect(restoredProject?.createdAt).toBeInstanceOf(Date)

    const restoredEvent = await prisma.aiOfficeCloneEvent.findFirst({ where: { projectId: testProjectId } })
    expect(restoredEvent).not.toBeNull()
    expect(typeof restoredEvent?.id).toBe("bigint")
    expect(restoredEvent?.id).toBe(event.id)

    const restoredTask = await prisma.aiOfficeCloneTask.findUnique({ where: { id: testTaskId } })
    expect(restoredTask).not.toBeNull()
    expect(restoredTask?.state).toBe("COMPLETED")

    // 6. Verify restored artifact on disk
    const restoredDiskArtifact = path.join(tmpRestoreArtifactsDir, relArtifactPath)
    expect(fs.existsSync(restoredDiskArtifact)).toBe(true)
    const restoredContent = await fs.promises.readFile(restoredDiskArtifact, "utf8")
    expect(restoredContent).toBe("Integration artifact test content")
  })
})
