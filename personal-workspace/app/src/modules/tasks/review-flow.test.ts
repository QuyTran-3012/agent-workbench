import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  headers: vi.fn(() => new Headers()),
  cookies: vi.fn(async () => ({ get: () => undefined })),
  revalidatePath: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
}))

vi.mock("@/server/auth", () => ({
  auth: { api: { getSession: mocks.getSession } },
}))

vi.mock("next/headers", () => ({
  headers: mocks.headers,
  cookies: mocks.cookies,
}))

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}))

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  notFound: mocks.notFound,
}))

import { prisma } from "@/server/db"
import {
  createTaskForUser,
  getTaskByIdForUser,
  updateTaskForUser,
  claimTaskForUser,
  claimTaskReviewForUser,
  approveTaskReviewForUser,
  rejectTaskReviewForUser,
  addTaskCommentForUser,
} from "./service"
import { listTaskHistory } from "./repository"

const runId = randomUUID().slice(0, 8)
const ownerEmail = `review-flow-${runId}@example.test`

describe.skipIf(!process.env.DATABASE_URL_TEST)("Tasks review and delegation flow integration", () => {
  let ownerUser: {
    id: string
    name: string
    email: string
    role: "user" | "admin"
    banned: boolean | null
    image: string | null
  }

  beforeAll(async () => {
    if (new URL(process.env.DATABASE_URL!).pathname !== "/personal_workspace_test") {
      throw new Error("TEST_DATABASE_REQUIRED")
    }

    const u = await prisma.user.create({
      data: {
        id: randomUUID(),
        name: "Flow QA Owner",
        email: ownerEmail,
        role: "user",
        emailVerified: true,
        modules: { create: { module: "tasks" } },
      },
    })
    ownerUser = { ...u, role: "user" as const, banned: null, image: null }

    mocks.getSession.mockResolvedValue({ user: ownerUser })
  })

  afterAll(async () => {
    if (ownerUser?.id) {
      await prisma.task.deleteMany({ where: { ownerId: ownerUser.id } })
      await prisma.userModule.deleteMany({ where: { userId: ownerUser.id } })
      await prisma.user.delete({ where: { id: ownerUser.id } })
    }
  })

  it("1. Planner creates ticket in Backlog with assignedAgent as planner, then assigns to Antigravity in To Do atomically", async () => {
    // Step 1: Create ticket in Backlog
    const created = await createTaskForUser({
      title: "Flow Test Feature",
      description: "Implement feature with full review cycle",
      status: "backlog",
      priority: "high",
      assignedAgent: "planner",
    })

    expect(created.ok).toBe(true)
    if (!created.ok) return

    expect(created.data.status).toBe("backlog")
    expect(created.data.assignedAgent).toBe("planner")
    expect(created.data.version).toBe(1)

    const taskId = created.data.id

    // Step 2: Transitions Backlog -> To Do AND assigns to Antigravity in one atomic operation
    const dispatched = await updateTaskForUser(taskId, {
      expectedVersion: 1,
      status: "to_do",
      assignedAgent: "antigravity",
    })

    expect(dispatched.ok).toBe(true)
    if (!dispatched.ok) return

    expect(dispatched.data.status).toBe("to_do")
    expect(dispatched.data.assignedAgent).toBe("antigravity")
    expect(dispatched.data.version).toBe(2)

    // Verify history recorded both changes atomically
    const history = await listTaskHistory(prisma, ownerUser.id, taskId)
    expect(history).not.toBeNull()

    const statusChange = history?.items.find((h) => h.field === "status" && h.newValue === "to_do")
    const assignChange = history?.items.find((h) => h.field === "assignedAgent" && h.newValue === "antigravity")

    expect(statusChange).toBeDefined()
    expect(assignChange).toBeDefined()
    expect(assignChange?.oldValue).toBe("planner")
  })

  it("2. Claiming restrictions: Codex cannot claim Antigravity task; Antigravity claims and reports to In Review", async () => {
    const created = await createTaskForUser({
      title: "Task for AGY",
      description: "Write module X",
      status: "to_do",
      assignedAgent: "antigravity",
    })
    if (!created.ok) throw new Error("CREATE_FAILED")
    const taskId = created.data.id

    // Codex tries to claim Antigravity's task -> CONFLICT
    const codexClaim = await claimTaskForUser(taskId, {
      expectedVersion: 1,
      agent: "codex",
    })
    expect(codexClaim.ok).toBe(false)
    if (codexClaim.ok) return
    expect(codexClaim.code).toBe("CONFLICT")

    // Antigravity claims task -> SUCCESS
    const agyClaim = await claimTaskForUser(taskId, {
      expectedVersion: 1,
      agent: "antigravity",
    })
    expect(agyClaim.ok).toBe(true)
    if (!agyClaim.ok) return
    expect(agyClaim.data.status).toBe("in_progress")
    expect(agyClaim.data.assignedAgent).toBe("antigravity")
    expect(agyClaim.data.version).toBe(2)

    // Antigravity adds report comment and transitions to in_review
    const reportComment = await addTaskCommentForUser(taskId, {
      expectedVersion: 2,
      body: "[antigravity]\nCompleted implementation, all tests pass.",
    })
    expect(reportComment.ok).toBe(true)
    if (!reportComment.ok) return

    const inReview = await updateTaskForUser(taskId, {
      expectedVersion: reportComment.data.version,
      status: "in_review",
    })
    expect(inReview.ok).toBe(true)
    if (!inReview.ok) return
    expect(inReview.data.status).toBe("in_review")
  })

  it("3. Review cycle: Reviewer receives task (assignedAgent -> reviewer), rejects with feedback (assignedAgent -> executor)", async () => {
    // Create task, claim by AGY, report to in_review
    const created = await createTaskForUser({
      title: "Task for Review Cycle",
      description: "Build payment gateway",
      status: "to_do",
      assignedAgent: "antigravity",
    })
    if (!created.ok) throw new Error("CREATE_FAILED")
    const taskId = created.data.id

    const claimed = await claimTaskForUser(taskId, { expectedVersion: 1, agent: "antigravity" })
    if (!claimed.ok) throw new Error("CLAIM_FAILED")

    const report = await addTaskCommentForUser(taskId, {
      expectedVersion: 2,
      body: "[antigravity]\nPayment module finished.",
    })
    if (!report.ok) throw new Error("REPORT_COMMENT_FAILED")

    const submitted = await updateTaskForUser(taskId, {
      expectedVersion: report.data.version,
      status: "in_review",
    })
    if (!submitted.ok) throw new Error("SUBMIT_FAILED")
    expect(submitted.data.status).toBe("in_review")
    expect(submitted.data.version).toBe(4)

    // Step 5: Reviewer Codex claims review -> assignedAgent transitions from antigravity to codex
    const reviewClaimed = await claimTaskReviewForUser(taskId, {
      expectedVersion: 4,
      agent: "codex",
    })
    expect(reviewClaimed.ok).toBe(true)
    if (!reviewClaimed.ok) return

    expect(reviewClaimed.data.status).toBe("in_review")
    expect(reviewClaimed.data.assignedAgent).toBe("codex")
    expect(reviewClaimed.data.version).toBe(5)

    // Reviewer reads prompt, comments, and history
    const detail = await getTaskByIdForUser(taskId)
    expect(detail.ok).toBe(true)
    if (!detail.ok) return
    expect(detail.data.description).toBe("Build payment gateway")
    expect(detail.data.comments.length).toBeGreaterThanOrEqual(1)

    // Step 7: Review NOT passed -> Reviewer rejects with feedback
    // Must return to To Do and reassign back to Antigravity (determined from history)
    const rejected = await rejectTaskReviewForUser(taskId, {
      expectedVersion: 5,
      reason: "Missing edge case tests for refund workflow",
      agent: "codex",
    })
    expect(rejected.ok).toBe(true)
    if (!rejected.ok) return

    expect(rejected.data.status).toBe("to_do")
    expect(rejected.data.assignedAgent).toBe("antigravity")
    expect(rejected.data.version).toBe(6)

    // Verify history recorded the rejection and reassignment
    const hist = await listTaskHistory(prisma, ownerUser.id, taskId)
    expect(hist).not.toBeNull()
    const returnedEntry = hist?.items.find(
      (h) => h.field === "assignedAgent" && h.newValue === "antigravity" && h.oldValue === "codex"
    )
    expect(returnedEntry).toBeDefined()

    // Step 4 & 5 again: Antigravity claims, fixes, and resubmits
    const reClaim = await claimTaskForUser(taskId, { expectedVersion: 6, agent: "antigravity" })
    expect(reClaim.ok).toBe(true)
    if (!reClaim.ok) return

    const reReport = await addTaskCommentForUser(taskId, {
      expectedVersion: 7,
      body: "[antigravity]\nRefund workflow added and verified.",
    })
    if (!reReport.ok) return

    const reInReview = await updateTaskForUser(taskId, {
      expectedVersion: reReport.data.version,
      status: "in_review",
    })
    expect(reInReview.ok).toBe(true)
    if (!reInReview.ok) return
    expect(reInReview.data.version).toBe(9)

    // Step 6: Reviewer claims and approves -> Done, assignedAgent stays Codex
    const claim2 = await claimTaskReviewForUser(taskId, { expectedVersion: 9, agent: "codex" })
    expect(claim2.ok).toBe(true)
    if (!claim2.ok) return
    expect(claim2.data.version).toBe(10)

    const approved = await approveTaskReviewForUser(taskId, {
      expectedVersion: 10,
      evidence: "Refund tests verified; approved for release",
      agent: "codex",
    })
    expect(approved.ok).toBe(true)
    if (!approved.ok) return

    expect(approved.data.status).toBe("done")
    expect(approved.data.assignedAgent).toBe("codex")
    expect(approved.data.version).toBe(11)
  })

  it("4. Missing history / legacy task: reject stops and errors when executor cannot be determined, never guesses", async () => {
    // Direct creation of legacy in_review task without executor history
    const legacy = await createTaskForUser({
      title: "Legacy Orphan Task",
      description: "Old task from previous import",
      status: "in_review",
      assignedAgent: "reviewer",
    })
    if (!legacy.ok) throw new Error("CREATE_FAILED")
    const taskId = legacy.data.id

    // Reviewer tries to reject without specifying reassignTo and no history
    const rejectAttempt = await rejectTaskReviewForUser(taskId, {
      expectedVersion: 1,
      reason: "Cannot pass review",
      agent: "reviewer",
    })

    // Must be rejected with EXECUTOR_NOT_DETERMINED conflict
    expect(rejectAttempt.ok).toBe(false)
    if (rejectAttempt.ok) return
    expect(rejectAttempt.code).toBe("CONFLICT")
    if ("message" in rejectAttempt) {
      expect(rejectAttempt.message).toBe("EXECUTOR_NOT_DETERMINED")
    }

    // Task remains untouched in in_review
    const check = await getTaskByIdForUser(taskId)
    expect(check.ok).toBe(true)
    if (!check.ok) return
    expect(check.data.status).toBe("in_review")
    expect(check.data.version).toBe(1)
  })

  it("5. Concurrency & Optimistic locking on review operations", async () => {
    const created = await createTaskForUser({
      title: "Concurrency Review Task",
      description: "Test version conflicts",
      status: "in_review",
      assignedAgent: "antigravity",
    })
    if (!created.ok) throw new Error("CREATE_FAILED")
    const taskId = created.data.id

    // Stale version on claim review
    const staleClaim = await claimTaskReviewForUser(taskId, {
      expectedVersion: 999,
      agent: "codex",
    })
    expect(staleClaim.ok).toBe(false)
    if (!staleClaim.ok && "reason" in staleClaim) {
      expect(staleClaim.code).toBe("CONFLICT")
      expect(staleClaim.reason).toBe("VERSION_MISMATCH")
    }

    // Valid claim
    const validClaim = await claimTaskReviewForUser(taskId, {
      expectedVersion: 1,
      agent: "codex",
    })
    expect(validClaim.ok).toBe(true)
    if (!validClaim.ok) return
    expect(validClaim.data.version).toBe(2)

    // Stale version on approve
    const staleApprove = await approveTaskReviewForUser(taskId, {
      expectedVersion: 1, // Stale!
      evidence: "Passed",
      agent: "codex",
    })
    expect(staleApprove.ok).toBe(false)
    if (!staleApprove.ok && "reason" in staleApprove) {
      expect(staleApprove.code).toBe("CONFLICT")
      expect(staleApprove.reason).toBe("VERSION_MISMATCH")
    }
  })
})
