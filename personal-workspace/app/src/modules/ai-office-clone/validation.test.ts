import { describe, expect, it } from "vitest"
import {
  ApprovalInputSchema,
  HandoffContractSchema,
  PlanCreateSchema,
  ProjectCreateSchema,
  StartTaskInputSchema,
} from "./validation"

describe("AI Office Clone Contracts & Validation", () => {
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
})
