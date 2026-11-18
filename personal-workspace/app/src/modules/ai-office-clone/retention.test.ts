import { describe, expect, it, vi, beforeEach, afterEach } from "vitest"
import * as fs from "node:fs"
import * as path from "node:path"
import * as os from "node:os"
import { planRetention, applyRetention, type RetentionItem } from "./retention"
import { type PrismaClient } from "@/generated/prisma/client"

describe("retention module unit tests", () => {
  let artifactsRoot: string

  beforeEach(async () => {
    artifactsRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), "retention-test-"))
  })

  afterEach(async () => {
    if (artifactsRoot) {
      await fs.promises.rm(artifactsRoot, { recursive: true, force: true }).catch(() => {})
    }
  })

  it("retention never selects artifacts of running tasks or referenced by approvals", async () => {
    const now = new Date("2026-11-18T00:00:00Z")
    const oldDate = new Date("2026-09-01T00:00:00Z") // > 30 days ago

    // File structure:
    // Task 1: RUNNING (should never be selected)
    const task1LogDir = path.join(artifactsRoot, "task-1", "runs", "RUN-1")
    await fs.promises.mkdir(task1LogDir, { recursive: true })
    const task1Stdout = path.join(task1LogDir, "stdout.log")
    await fs.promises.writeFile(task1Stdout, "task 1 log")

    // Task 2: COMPLETED, old, but referenced by an approval
    const task2LogDir = path.join(artifactsRoot, "task-2", "runs", "RUN-2")
    await fs.promises.mkdir(task2LogDir, { recursive: true })
    const task2Stdout = path.join(task2LogDir, "stdout.log")
    await fs.promises.writeFile(task2Stdout, "task 2 log")

    // Task 3: COMPLETED, old, NOT referenced by approval, release or handoff (eligible!)
    const task3LogDir = path.join(artifactsRoot, "task-3", "runs", "RUN-3")
    await fs.promises.mkdir(task3LogDir, { recursive: true })
    const task3Stdout = path.join(task3LogDir, "stdout.log")
    const task3Stderr = path.join(task3LogDir, "stderr.log")
    await fs.promises.writeFile(task3Stdout, "task 3 stdout")
    await fs.promises.writeFile(task3Stderr, "task 3 stderr")

    // Task 3 also has non-log artifact (e.g. output/result.json - must NOT be selected)
    const task3Result = path.join(artifactsRoot, "task-3", "runs", "RUN-3", "result.json")
    await fs.promises.writeFile(task3Result, "important result")

    const mockDb = {
      aiOfficeCloneTask: {
        findMany: vi.fn().mockResolvedValue([
          { id: "task-1", state: "RUNNING", updatedAt: oldDate },
          { id: "task-2", state: "COMPLETED", updatedAt: oldDate },
          { id: "task-3", state: "COMPLETED", updatedAt: oldDate },
        ]),
      },
      aiOfficeCloneApproval: {
        findMany: vi.fn().mockResolvedValue([
          { targetId: "task-2", taskIds: ["task-2"] },
        ]),
      },
      aiOfficeCloneRelease: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      aiOfficeCloneHandoff: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      aiOfficeCloneEvent: { delete: vi.fn(), deleteMany: vi.fn() },
      aiOfficeCloneAuditLog: { delete: vi.fn(), deleteMany: vi.fn() },
    } as unknown as PrismaClient

    const items = await planRetention(mockDb, {
      artifactsRoot,
      now,
      keepDays: 30,
    })

    const selectedPaths = items.map((i) => path.normalize(i.filePath))
    expect(selectedPaths).not.toContain(path.normalize(task1Stdout))
    expect(selectedPaths).not.toContain(path.normalize(task2Stdout))
    expect(selectedPaths).not.toContain(path.normalize(task3Result))

    expect(selectedPaths).toContain(path.normalize(task3Stdout))
    expect(selectedPaths).toContain(path.normalize(task3Stderr))

    // Ensure events and audit logs are never deleted or queried for deletion
    expect(mockDb.aiOfficeCloneEvent.delete).not.toHaveBeenCalled()
    expect(mockDb.aiOfficeCloneEvent.deleteMany).not.toHaveBeenCalled()
    expect(mockDb.aiOfficeCloneAuditLog.delete).not.toHaveBeenCalled()
    expect(mockDb.aiOfficeCloneAuditLog.deleteMany).not.toHaveBeenCalled()
  })

  it("retention rejects symlinked or outside-root paths", async () => {
    const now = new Date("2026-11-18T00:00:00Z")
    const oldDate = new Date("2026-09-01T00:00:00Z")

    // 1. Outside directory
    const outsideDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "retention-outside-"))
    const outsideFile = path.join(outsideDir, "outside.log")
    await fs.promises.writeFile(outsideFile, "outside secret log")

    // 2. Terminal task with symlink
    const taskDir = path.join(artifactsRoot, "task-symlink", "runs", "RUN-1")
    await fs.promises.mkdir(taskDir, { recursive: true })
    const symlinkTarget = path.join(taskDir, "stdout.log")

    let symlinkSupported = false
    try {
      await fs.promises.symlink(outsideFile, symlinkTarget)
      symlinkSupported = true
    } catch {
      // Windows unprivileged symlinks might throw EPERM without developer mode
    }

    const mockDb = {
      aiOfficeCloneTask: {
        findMany: vi.fn().mockResolvedValue([
          { id: "task-symlink", state: "COMPLETED", updatedAt: oldDate },
        ]),
      },
      aiOfficeCloneApproval: { findMany: vi.fn().mockResolvedValue([]) },
      aiOfficeCloneRelease: { findMany: vi.fn().mockResolvedValue([]) },
      aiOfficeCloneHandoff: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaClient

    // Test planRetention rejects symlinks and outside-root files
    const plannedItems = await planRetention(mockDb, {
      artifactsRoot,
      now,
      keepDays: 30,
    })

    const selectedPaths = plannedItems.map((i) => path.normalize(i.filePath))
    if (symlinkSupported) {
      expect(selectedPaths).not.toContain(path.normalize(symlinkTarget))
    }
    expect(selectedPaths).not.toContain(path.normalize(outsideFile))

    // 3. Test applyRetention rejects outside-root paths
    const outsideItem: RetentionItem = {
      taskId: "task-outside",
      filePath: outsideFile,
      relativePath: "../../outside.log",
      reason: "malicious_attempt",
    }
    const outsideResult = await applyRetention([outsideItem], {
      confirm: true,
      artifactsRoot,
    })
    expect(outsideResult.deletedCount).toBe(0)
    expect(fs.existsSync(outsideFile)).toBe(true)

    // 4. Test applyRetention: file replaced by symlink between plan and apply is NOT deleted
    if (symlinkSupported) {
      const legitFile = path.join(taskDir, "stderr.log")
      await fs.promises.writeFile(legitFile, "legit log to be swapped")

      const itemsToApply: RetentionItem[] = [
        {
          taskId: "task-symlink",
          filePath: legitFile,
          relativePath: "task-symlink/runs/RUN-1/stderr.log",
          reason: "old_terminal_task_run_log",
        },
      ]

      // Attacker swaps legitFile with a symlink pointing to outside secret file
      await fs.promises.unlink(legitFile)
      await fs.promises.symlink(outsideFile, legitFile)

      const swapResult = await applyRetention(itemsToApply, {
        confirm: true,
        artifactsRoot,
      })

      // The symlinked file must NOT be deleted
      expect(swapResult.deletedCount).toBe(0)
      expect(fs.existsSync(outsideFile)).toBe(true)
      const stats = await fs.promises.lstat(legitFile)
      expect(stats.isSymbolicLink()).toBe(true)
    }

    await fs.promises.rm(outsideDir, { recursive: true, force: true }).catch(() => {})
  })
})
