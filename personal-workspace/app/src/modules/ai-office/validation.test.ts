import { describe, expect, it } from "vitest"
import {
  ApprovalInputSchema,
  HandoffContractSchema,
  PlanCreateSchema,
  ProjectCreateSchema,
  StartTaskInputSchema,
  parseAndValidateTasksJson,
  TasksJsonValidationError,
  TaskPlanItemSchema,
} from "./validation"

describe("AI Office Contracts & Validation", () => {
  const validSha256 =
    "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90"
  const invalidSha = "not-a-valid-sha"

  it("should validate project creation input", () => {
    const valid = ProjectCreateSchema.safeParse({
      key: "clone-demo",
      name: "Clone Demo Project",
      repoRoot: "D:/repo",
      ownerId: "user-123",
    })
    expect(valid.success).toBe(true)

    const invalidKey = ProjectCreateSchema.safeParse({
      key: "invalid key with spaces",
      name: "Project",
      repoRoot: "D:/repo",
      ownerId: "user-123",
    })
    expect(invalidKey.success).toBe(false)
  })

  it("should validate plan creation with strict 64-character hex digest", () => {
    const valid = PlanCreateSchema.safeParse({
      requestId: "req-1",
      planVersion: 1,
      digest: validSha256,
    })
    expect(valid.success).toBe(true)

    const invalid = PlanCreateSchema.safeParse({
      requestId: "req-1",
      planVersion: 1,
      digest: invalidSha,
    })
    expect(invalid.success).toBe(false)
  })

  it("should validate approval input schema with version, digest and taskIds", () => {
    const valid = ApprovalInputSchema.safeParse({
      scope: "plan",
      targetId: "plan-1",
      planVersion: 2,
      digest: validSha256,
      taskIds: ["task-1", "task-2"],
      actorId: "admin-1",
      channel: "web",
      action: "approve",
    })
    expect(valid.success).toBe(true)

    const invalidDigest = ApprovalInputSchema.safeParse({
      scope: "plan",
      targetId: "plan-1",
      planVersion: 2,
      digest: "too-short",
      taskIds: ["task-1"],
      actorId: "admin-1",
    })
    expect(invalidDigest.success).toBe(false)

    const missingVersion = ApprovalInputSchema.safeParse({
      scope: "plan",
      targetId: "plan-1",
      digest: validSha256,
      taskIds: ["task-1"],
      actorId: "admin-1",
    })
    expect(missingVersion.success).toBe(false)

    const missingTaskIds = ApprovalInputSchema.safeParse({
      scope: "plan",
      targetId: "plan-1",
      planVersion: 2,
      digest: validSha256,
      actorId: "admin-1",
    })
    expect(missingTaskIds.success).toBe(false)

    const duplicateTaskIds = ApprovalInputSchema.safeParse({
      scope: "plan",
      targetId: "plan-1",
      planVersion: 2,
      digest: validSha256,
      taskIds: ["task-1", "task-1"],
      actorId: "admin-1",
    })
    expect(duplicateTaskIds.success).toBe(false)
  })

  it("should validate start task input with expected version and idempotency key", () => {
    const valid = StartTaskInputSchema.safeParse({
      taskId: "task-1",
      actorId: "user-1",
      expectedVersion: 1,
      idempotencyKey: "run-task-1-attempt-1",
    })
    expect(valid.success).toBe(true)
  })

  it("should validate handoff contract schema with artifacts and claimed checks", () => {
    const valid = HandoffContractSchema.safeParse({
      taskId: "task-1",
      fromRunId: "run-1",
      fromRole: "developer",
      toRole: "qa-engineer",
      artifacts: [
        {
          path: "src/feature.ts",
          type: "code",
          sha256: validSha256,
        },
      ],
      claimedChecks: {
        exitCode: 0,
        lintPassed: true,
      },
    })
    expect(valid.success).toBe(true)
  })

  describe("tasks.json validation (T6)", () => {
    it("parses valid array format tasks.json", () => {
      const validTasks = [
        {
          key: "TASK-1",
          title: "Implement database schema",
          phase: "implementation",
          assignedRole: "developer",
          priority: "high",
          dependencies: [],
        },
        {
          key: "TASK-2",
          title: "Implement verification tests",
          phase: "verification",
          assignedRole: "qa-engineer",
          priority: "medium",
          dependencies: ["TASK-1"],
        },
      ]

      const parsed = parseAndValidateTasksJson(JSON.stringify(validTasks))
      expect(parsed).toHaveLength(2)
      expect(parsed[0].key).toBe("TASK-1")
      expect(parsed[1].dependencies).toEqual(["TASK-1"])
    })

    it("parses valid object-wrapped format { tasks: [...] }", () => {
      const payload = {
        tasks: [
          {
            key: "TASK-001",
            title: "Task 1",
            dependencies: [],
          },
        ],
      }
      const parsed = parseAndValidateTasksJson(JSON.stringify(payload))
      expect(parsed).toHaveLength(1)
      expect(parsed[0].key).toBe("TASK-001")
    })

    it("parses tasks.json with workflow, requiresUi, and workflowReason", () => {
      const payload = [
        {
          key: "TASK-1",
          title: "Implement feature",
          workflow: "frontend-feature",
          requiresUi: true,
          workflowReason: "Touches page component",
        },
      ]
      const parsed = parseAndValidateTasksJson(JSON.stringify(payload))
      expect(parsed).toHaveLength(1)
      expect(parsed[0].workflow).toBe("frontend-feature")
      expect(parsed[0].requiresUi).toBe(true)
      expect(parsed[0].workflowReason).toBe("Touches page component")
    })

    it("accepts touchesBackend and keeps it", () => {
      const payload = [
        {
          key: "TASK-1",
          title: "Implement backend feature",
          touchesBackend: true,
        },
      ]
      const parsed = parseAndValidateTasksJson(JSON.stringify(payload))
      expect(parsed).toHaveLength(1)
      expect(parsed[0].touchesBackend).toBe(true)
    })

    it("ignores legacy stageContext skills", () => {
      const payload = [
        {
          key: "TASK-1",
          title: "Implement feature",
          stageContext: {
            implementation: {
              documents: ["plan.md"],
              skills: ["shadcn"],
            },
          },
        },
      ]
      const parsed = parseAndValidateTasksJson(JSON.stringify(payload))
      expect(parsed).toHaveLength(1)
      expect(parsed[0].stageContext?.implementation).toEqual({
        documents: ["plan.md"],
      })
      expect((parsed[0].stageContext?.implementation as Record<string, unknown> | undefined)?.skills).toBeUndefined()
    })

    it("parses tasks.json without workflow, requiresUi, and workflowReason", () => {
      const payload = [
        {
          key: "TASK-1",
          title: "Implement feature",
        },
      ]
      const parsed = parseAndValidateTasksJson(JSON.stringify(payload))
      expect(parsed).toHaveLength(1)
      expect(parsed[0].workflow).toBeUndefined()
      expect(parsed[0].requiresUi).toBeUndefined()
      expect(parsed[0].workflowReason).toBeUndefined()
    })

    it("parses tasks.json with unknown workflow id leniently without schema error", () => {
      const payload = [
        {
          key: "TASK-1",
          title: "Implement feature",
          workflow: "unknown-custom-workflow-id",
        },
      ]
      const parsed = parseAndValidateTasksJson(JSON.stringify(payload))
      expect(parsed).toHaveLength(1)
      expect(parsed[0].workflow).toBe("unknown-custom-workflow-id")
    })

    it("reports the real problems instead of one opaque root error", () => {
      const payload = [
        {
          key: "TASK-1",
          title: "Bad stage and script",
          stageContext: { "security-review": { documents: [] } },
          verificationScripts: { appDir: ".", scripts: ["lint", "test:integration"] },
        },
      ]
      let message = ""
      try {
        parseAndValidateTasksJson(JSON.stringify(payload))
      } catch (err) {
        message = (err as Error).message
      }
      expect(message).toContain("security-review")
      expect(message).toContain("verificationScripts.scripts.1")
      expect(message).not.toBe("tasks.json validation failed: root: Invalid input")
    })

    it("rejects duplicate task keys", () => {
      const payload = [
        { key: "TASK-1", title: "Task 1" },
        { key: "TASK-1", title: "Task 1 duplicate" },
      ]
      expect(() => parseAndValidateTasksJson(JSON.stringify(payload))).toThrowError(
        TasksJsonValidationError
      )
    })

    it("rejects self-dependencies", () => {
      const payload = [{ key: "TASK-1", title: "Self dependent", dependencies: ["TASK-1"] }]
      expect(() => parseAndValidateTasksJson(JSON.stringify(payload))).toThrowError(
        /cannot depend on itself/
      )
    })

    it("rejects non-existent dependency targets", () => {
      const payload = [{ key: "TASK-1", title: "Missing dep", dependencies: ["TASK-999"] }]
      expect(() => parseAndValidateTasksJson(JSON.stringify(payload))).toThrowError(
        /non-existent task 'TASK-999'/
      )
    })

    it("detects and rejects direct and indirect dependency cycles", () => {
      // Direct cycle: TASK-1 -> TASK-2 -> TASK-1
      const directCycle = [
        { key: "TASK-1", title: "T1", dependencies: ["TASK-2"] },
        { key: "TASK-2", title: "T2", dependencies: ["TASK-1"] },
      ]
      expect(() => parseAndValidateTasksJson(JSON.stringify(directCycle))).toThrowError(
        /Cyclic dependency detected/
      )

      // Indirect cycle: TASK-1 -> TASK-2 -> TASK-3 -> TASK-1
      const indirectCycle = [
        { key: "TASK-1", title: "T1", dependencies: ["TASK-3"] },
        { key: "TASK-2", title: "T2", dependencies: ["TASK-1"] },
        { key: "TASK-3", title: "T3", dependencies: ["TASK-2"] },
      ]
      expect(() => parseAndValidateTasksJson(JSON.stringify(indirectCycle))).toThrowError(
        /Cyclic dependency detected/
      )
    })

    it("rejects payloads exceeding size limits or empty arrays", () => {
      expect(() => parseAndValidateTasksJson("[]")).toThrowError(
        /must contain at least one task/
      )
      expect(() => parseAndValidateTasksJson("invalid json")).toThrowError(
        /Invalid JSON/
      )
      expect(() =>
        parseAndValidateTasksJson('[{"key":"TASK-1","title":"T1"}]', { maxSizeBytes: 10 })
      ).toThrowError(/exceeds limit/)
    })
  })
  it("accepts stageContext only for real execution stage IDs", () => {
    const item = (key: string) => ({ key: "TASK-1", title: "T1", stageContext: { [key]: { documents: ["plan.md"] } } })
    expect(TaskPlanItemSchema.safeParse(item("final-review")).success).toBe(true)
    expect(TaskPlanItemSchema.safeParse(item("Implementation")).success).toBe(false)
  })

  describe("externalDependencies validation", () => {
    it("defaults externalDependencies to [] and accepts valid external task keys", () => {
      const payload = [
        { key: "TASK-301", title: "Catalog", externalDependencies: ["TASK-201"] },
        { key: "TASK-302", title: "Search" },
      ]
      const parsed = parseAndValidateTasksJson(JSON.stringify(payload))
      expect(parsed[0].externalDependencies).toEqual(["TASK-201"])
      expect(parsed[1].externalDependencies).toEqual([])
    })

    it("rejects invalid key format in externalDependencies", () => {
      const payload = [
        { key: "TASK-301", title: "Catalog", externalDependencies: ["BAD-KEY"] },
      ]
      expect(() => parseAndValidateTasksJson(JSON.stringify(payload))).toThrowError(
        /External dependency must match TASK-<n> format/
      )
    })

    it("rejects externalDependencies referencing a key from the same plan with 'use dependencies'", () => {
      const payload = [
        { key: "TASK-301", title: "Catalog" },
        { key: "TASK-302", title: "Search", externalDependencies: ["TASK-301"] },
      ]
      expect(() => parseAndValidateTasksJson(JSON.stringify(payload))).toThrowError(
        /use dependencies/
      )
    })
  })
})

describe("task rule metadata", () => {
  it("bounds and deduplicates optional tags/product cases and rejects invalid risk", async () => {
    const { TaskPlanItemSchema } = await import("./validation")
    const base = { key: "TASK-1", title: "Task" }
    expect(TaskPlanItemSchema.parse(base)).toMatchObject({ risk: "medium" })
    expect(TaskPlanItemSchema.parse({ ...base, tags: [" React ", "react"], productCases: ["Upload", "upload"], risk: "low" }))
      .toMatchObject({ tags: ["react"], productCases: ["upload"], risk: "low" })
    for (const extra of [{ risk: "critical" }, { tags: [""] }, { productCases: ["x".repeat(81)] }, { tags: Array(33).fill("x") }]) {
      expect(TaskPlanItemSchema.safeParse({ ...base, ...extra }).success).toBe(false)
    }
  })
})
