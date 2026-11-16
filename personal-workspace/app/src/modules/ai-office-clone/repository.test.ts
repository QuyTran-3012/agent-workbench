import { describe, expect, it, vi } from "vitest"
import { type PrismaTransactionClient } from "./events"
import {
  addTaskDependency,
  assertNoDependencyCycle,
  CrossProjectDependencyError,
  DependencyCycleError,
  createTask,
  TaskPlanProjectMismatchError,
} from "./repository"

describe("AI Office Clone Repository & Cycle Detection Unit Tests", () => {
  it("should throw DependencyCycleError on self-dependency A -> A", async () => {
    const mockTx = {} as unknown as PrismaTransactionClient
    await expect(assertNoDependencyCycle(mockTx, "task-A", "task-A")).rejects.toThrow(
      DependencyCycleError
    )
  })

  it("should throw DependencyCycleError on direct 2-node cycle A -> B -> A", async () => {
    // Current state in DB: task-B depends on task-A (edge: task-B -> task-A)
    // Attempting to add: task-A depends on task-B (edge: task-A -> task-B)
    const mockTx = {
      aiOfficeCloneTaskDependency: {
        findMany: vi.fn().mockImplementation(({ where }: { where: { taskId: string } }) => {
          if (where.taskId === "task-B") {
            return Promise.resolve([{ dependsOnTaskId: "task-A" }])
          }
          return Promise.resolve([])
        }),
      },
    } as unknown as PrismaTransactionClient

    await expect(
      assertNoDependencyCycle(mockTx, "task-A", "task-B")
    ).rejects.toThrow(DependencyCycleError)
  })

  it("should throw DependencyCycleError on multi-node cycle A -> B -> C -> A", async () => {
    // Current state in DB: C -> B, B -> A
    // Attempting to add: A -> C
    const mockTx = {
      aiOfficeCloneTaskDependency: {
        findMany: vi.fn().mockImplementation(({ where }: { where: { taskId: string } }) => {
          if (where.taskId === "task-C") {
            return Promise.resolve([{ dependsOnTaskId: "task-B" }])
          }
          if (where.taskId === "task-B") {
            return Promise.resolve([{ dependsOnTaskId: "task-A" }])
          }
          return Promise.resolve([])
        }),
      },
    } as unknown as PrismaTransactionClient

    await expect(
      assertNoDependencyCycle(mockTx, "task-A", "task-C")
    ).rejects.toThrow(DependencyCycleError)
  })

  it("should pass when adding a valid DAG edge A -> B when B -> C", async () => {
    // Current state in DB: B -> C
    // Attempting to add: A -> B
    const mockTx = {
      aiOfficeCloneTaskDependency: {
        findMany: vi.fn().mockImplementation(({ where }: { where: { taskId: string } }) => {
          if (where.taskId === "task-B") {
            return Promise.resolve([{ dependsOnTaskId: "task-C" }])
          }
          return Promise.resolve([])
        }),
      },
    } as unknown as PrismaTransactionClient

    await expect(
      assertNoDependencyCycle(mockTx, "task-A", "task-B")
    ).resolves.toBeUndefined()
  })

  it("should throw CrossProjectDependencyError when tasks belong to different projects", async () => {
    const mockTx = {
      aiOfficeCloneTask: {
        findUnique: vi.fn().mockImplementation(({ where }: { where: { id: string } }) => {
          if (where.id === "task-1") {
            return Promise.resolve({ id: "task-1", projectId: "prj-alpha" })
          }
          if (where.id === "task-2") {
            return Promise.resolve({ id: "task-2", projectId: "prj-beta" })
          }
          return Promise.resolve(null)
        }),
      },
    } as unknown as PrismaTransactionClient

    await expect(
      addTaskDependency(mockTx, "task-1", "task-2")
    ).rejects.toThrow(CrossProjectDependencyError)
  })

  it("rejects creating a task with a plan from another project", async () => {
    const create = vi.fn()
    const mockTx = {
      aiOfficeClonePlan: {
        findUnique: vi.fn().mockResolvedValue({
          request: { projectId: "project-beta" },
        }),
      },
      aiOfficeCloneTask: { create },
    } as unknown as PrismaTransactionClient

    await expect(
      createTask(mockTx, {
        projectId: "project-alpha",
        planId: "plan-beta",
        key: "TASK-1",
        title: "Cross-project task",
      })
    ).rejects.toThrow(TaskPlanProjectMismatchError)
    expect(create).not.toHaveBeenCalled()
  })

  describe("T5 Agent Profiles & Project Repository Tests", () => {
    it("throws DuplicateProfileError when adding a duplicate profile with NULL projectId", async () => {
      const { createAgentProfile, DuplicateProfileError } = await import("./repository")
      const mockTx = {
        aiOfficeCloneAgentProfile: {
          findFirst: vi.fn().mockResolvedValue({
            id: "profile-1",
            projectId: null,
            stage: "requirements",
            role: "requirement-analyst",
          }),
        },
      } as unknown as PrismaTransactionClient

      await expect(
        createAgentProfile(mockTx, {
          projectId: null,
          stage: "requirements",
          role: "requirement-analyst",
          cli: "claude",
        })
      ).rejects.toThrow(DuplicateProfileError)
    })

    it("throws ApproverRoleCannotHaveCliError when creating an approver profile with a CLI", async () => {
      const { createAgentProfile } = await import("./repository")
      const { ApproverRoleCannotHaveCliError } = await import("./roles")
      const mockTx = {} as unknown as PrismaTransactionClient

      await expect(
        createAgentProfile(mockTx, {
          stage: "approval",
          role: "plan-approver",
          cli: "claude",
        })
      ).rejects.toThrow(ApproverRoleCannotHaveCliError)
    })

    it("throws ConcurrencyVersionError when updating project with mismatched expectedVersion", async () => {
      const { updateProjectWithVersion, ConcurrencyVersionError } = await import("./repository")
      const mockTx = {
        aiOfficeCloneProject: {
          findUnique: vi.fn().mockResolvedValue({
            id: "prj-1",
            version: 2,
            defaultBranch: "main",
            protectedBranches: ["main"],
          }),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        },
      } as unknown as PrismaTransactionClient

      await expect(
        updateProjectWithVersion(mockTx, {
          projectId: "prj-1",
          expectedVersion: 1,
          updates: { name: "New Name" },
        })
      ).rejects.toThrow(ConcurrencyVersionError)
    })

    it("partial update of protectedBranches preserves existing non-main defaultBranch", async () => {
      const { updateProjectWithVersion } = await import("./repository")
      let capturedUpdateData: Record<string, unknown> = {}
      const mockTx = {
        aiOfficeCloneProject: {
          findUnique: vi.fn().mockResolvedValue({
            id: "prj-dev",
            version: 1,
            defaultBranch: "develop",
            protectedBranches: ["develop", "staging"],
          }),
          updateMany: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) => {
            capturedUpdateData = args.data
            return { count: 1 }
          }),
          findUniqueOrThrow: vi.fn().mockResolvedValue({
            id: "prj-dev",
            version: 2,
            defaultBranch: "develop",
            protectedBranches: ["develop", "release/v1"],
          }),
        },
      } as unknown as PrismaTransactionClient

      const updated = await updateProjectWithVersion(mockTx, {
        projectId: "prj-dev",
        expectedVersion: 1,
        updates: {
          protectedBranches: ["release/v1"],
        },
      })

      expect(updated).toBeDefined()
      // Notice: develop was preserved in protectedBranches, not replaced by 'main'
      expect(capturedUpdateData.protectedBranches).toContain("develop")
      expect(capturedUpdateData.protectedBranches).toContain("release/v1")
      expect(capturedUpdateData.protectedBranches).not.toContain("main")
    })

    it("partial update of defaultBranch ensures new default branch is protected", async () => {
      const { updateProjectWithVersion } = await import("./repository")
      let capturedUpdateData: Record<string, unknown> = {}
      const mockTx = {
        aiOfficeCloneProject: {
          findUnique: vi.fn().mockResolvedValue({
            id: "prj-main",
            version: 1,
            defaultBranch: "main",
            protectedBranches: ["main"],
          }),
          updateMany: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) => {
            capturedUpdateData = args.data
            return { count: 1 }
          }),
          findUniqueOrThrow: vi.fn().mockResolvedValue({
            id: "prj-main",
            version: 2,
            defaultBranch: "production",
            protectedBranches: ["main", "production"],
          }),
        },
      } as unknown as PrismaTransactionClient

      await updateProjectWithVersion(mockTx, {
        projectId: "prj-main",
        expectedVersion: 1,
        updates: {
          defaultBranch: "production",
        },
      })

      expect(capturedUpdateData.defaultBranch).toBe("production")
      expect(capturedUpdateData.protectedBranches).toContain("production")
    })

    it("updateProjectWithVersion rejects invalid branch names", async () => {
      const { updateProjectWithVersion } = await import("./repository")
      const mockTx = {
        aiOfficeCloneProject: {
          findUnique: vi.fn().mockResolvedValue({
            id: "prj-1",
            version: 1,
            defaultBranch: "main",
            protectedBranches: ["main"],
          }),
        },
      } as unknown as PrismaTransactionClient

      await expect(
        updateProjectWithVersion(mockTx, {
          projectId: "prj-1",
          expectedVersion: 1,
          updates: {
            defaultBranch: "invalid//branch",
          },
        })
      ).rejects.toThrow(/Default branch name 'invalid\/\/branch' is invalid/)

      await expect(
        updateProjectWithVersion(mockTx, {
          projectId: "prj-1",
          expectedVersion: 1,
          updates: {
            protectedBranches: ["main", "bad..branch"],
          },
        })
      ).rejects.toThrow(/Protected branch name 'bad\.\.branch' is invalid/)
    })

    it("createProject supports defaultBranch different from main and validates it", async () => {
      const { createProject } = await import("./repository")
      let createdData: Record<string, unknown> = {}
      const mockTx = {
        aiOfficeCloneProject: {
          create: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) => {
            createdData = args.data
            return { id: "new-prj", ...args.data }
          }),
        },
      } as unknown as PrismaTransactionClient

      await createProject(mockTx, {
        key: "test-dev",
        name: "Dev Project",
        repoRoot: "D:\\Claude-storage",
        defaultBranch: "develop",
        protectedBranches: ["staging"],
        ownerId: "user-1",
      })

      expect(createdData.defaultBranch).toBe("develop")
      expect(createdData.protectedBranches).toContain("develop")
      expect(createdData.protectedBranches).toContain("staging")
      expect(createdData.protectedBranches).not.toContain("main")

      await expect(
        createProject(mockTx, {
          key: "test-bad",
          name: "Bad Project",
          repoRoot: "D:\\Claude-storage",
          defaultBranch: "bad..branch",
          ownerId: "user-1",
        })
      ).rejects.toThrow(/Default branch name 'bad\.\.branch' is invalid/)
    })

    it("throws ConcurrencyVersionError when updating agent profile with mismatched expectedVersion", async () => {
      const { updateAgentProfileWithVersion, ConcurrencyVersionError } = await import("./repository")
      const mockTx = {
        aiOfficeCloneAgentProfile: {
          findUnique: vi.fn().mockResolvedValue({
            id: "prof-1",
            role: "developer",
            version: 2,
          }),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        },
      } as unknown as PrismaTransactionClient

      await expect(
        updateAgentProfileWithVersion(mockTx, {
          profileId: "prof-1",
          expectedVersion: 1,
          updates: { model: "gemini-3.8-flash-high" },
        })
      ).rejects.toThrow(ConcurrencyVersionError)
    })
  })
})
