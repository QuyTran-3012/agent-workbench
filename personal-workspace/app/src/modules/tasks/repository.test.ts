import { randomUUID } from "node:crypto"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"

import { prisma } from "@/server/db"

import {
  addChecklistItem,
  addTaskComment,
  archiveTask,
  changeTaskStatus,
  createTask,
  deleteChecklistItem,
  getTaskBoard,
  getTaskById,
  getTaskByKey,
  getTodayTasksSummary,
  listTaskBoardColumn,
  listTaskHistory,
  listTaskComments,
  listTaskLabels,
  listTasks,
  restoreTask,
  toggleChecklistItem,
  updateChecklistItem,
  updateTask,
} from "./repository"
import { TASK_CHECKLIST_MAX_ITEMS, TASK_LIST_MAX_PAGE_SIZE } from "./types"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `tasks-repo-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)("Tasks repository (isolated test database)", () => {
  beforeAll(() => {
    if (
      new URL(process.env.DATABASE_URL!).pathname !== "/personal_workspace_test"
    ) {
      throw new Error("TEST_DATABASE_REQUIRED")
    }
  })

  afterEach(async () => {
    await prisma.user.deleteMany({
      where: { email: { startsWith: prefix } },
    })
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  const createUser = (suffix: string, role: "user" | "admin" = "user") =>
    prisma.user.create({
      data: {
        id: randomUUID(),
        email: email(suffix),
        name: `User ${suffix}`,
        role,
      },
    })

  it("keeps agent assignment owner-scoped and allows only one versioned claim", async () => {
    const owner = await createUser("agent-owner")
    const other = await createUser("agent-other")
    const created = await createTask(prisma, owner.id, {
      title: "Agent work",
      description: "Read the rules and implement only the brief.",
      assignedAgent: "Codex",
    })
    if (!created.ok) throw new Error("create failed")
    expect(created.data.assignedAgent).toBe("codex")
    const list = await listTasks(prisma, owner.id, { assignedAgent: "codex" })
    expect(list.items.map((task) => task.id)).toContain(created.data.id)
    expect(
      (await listTasks(prisma, other.id, { assignedAgent: "codex" })).items
    ).toEqual([])
    const wrong = await updateTask(
      prisma,
      owner.id,
      created.data.id,
      { expectedVersion: 1, status: "in_progress" },
      "claude"
    )
    expect(wrong).toMatchObject({ ok: false, reason: "NOT_READY" })
    const results = await Promise.all([
      updateTask(
        prisma,
        owner.id,
        created.data.id,
        { expectedVersion: 1, status: "in_progress" },
        "codex"
      ),
      updateTask(
        prisma,
        owner.id,
        created.data.id,
        { expectedVersion: 1, status: "in_progress" },
        "codex"
      ),
    ])
    expect(results.filter((value) => value.ok)).toHaveLength(1)
    expect(
      results.filter((value) => !value.ok && value.code === "CONFLICT")
    ).toHaveLength(1)
    const updated = await updateTask(prisma, owner.id, created.data.id, {
      expectedVersion: 2,
      assignedAgent: "custom-agent",
    })
    expect(updated).toMatchObject({
      ok: true,
      data: { assignedAgent: "custom-agent" },
    })
    const history = await listTaskHistory(prisma, owner.id, created.data.id)
    expect(
      history?.items.some(
        (row) =>
          row.field === "assignedAgent" && row.newValue === "custom-agent"
      )
    ).toBe(true)
  })

  it("bounds comments in details and mutations while preserving counts and owner-only pagination", async () => {
    const owner = await createUser("comments-owner")
    const other = await createUser("comments-other")
    const created = await createTask(prisma, owner.id, {
      title: "Many comments",
      dueDate: "0001-01-01",
    })
    if (!created.ok) throw new Error("Failed to create task")
    const taskId = created.data.id
    expect(created.data.dueDate).toBe("0001-01-01")
    // Seed enough rows to exceed both default and maximum page sizes.
    await prisma.taskComment.createMany({
      data: Array.from({ length: 55 }, (_, i) => ({
        id: randomUUID(),
        taskId,
        authorId: owner.id,
        body: `Comment ${i}`,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)),
      })),
    })
    const detail = await getTaskByKey(prisma, owner.id, created.data.ticketKey)
    expect(detail?.commentCount).toBe(55)
    expect(detail?.comments).toHaveLength(20)
    expect(detail?.commentsPagination.totalPages).toBe(3)
    const nextPage = await getTaskById(prisma, owner.id, taskId, {
      commentPage: 3,
    })
    expect(nextPage?.comments).toHaveLength(15)
    expect(nextPage?.comments[0].body).toBe("Comment 40")
    const maxPage = await listTaskComments(prisma, owner.id, taskId, 1, 500)
    expect(maxPage?.pageSize).toBe(50)
    expect(maxPage?.items).toHaveLength(50)
    const tail = await listTaskComments(prisma, owner.id, taskId, 2, 50)
    expect(tail?.items).toHaveLength(5)
    expect(tail?.items[0].body).toBe("Comment 50")
    expect(await listTaskComments(prisma, other.id, taskId)).toBeNull()
    const updated = await updateTask(prisma, owner.id, taskId, {
      title: "Updated",
      expectedVersion: 1,
    })
    if (!updated.ok) throw new Error("Update failed")
    expect(updated.data.comments).toHaveLength(20)
    expect(updated.data.commentCount).toBe(55)
    const archived = await archiveTask(prisma, owner.id, taskId, {
      expectedVersion: 2,
    })
    if (!archived.ok) throw new Error("Archive failed")
    expect(archived.data.comments).toHaveLength(20)
    const restored = await restoreTask(prisma, owner.id, taskId, {
      expectedVersion: 3,
    })
    if (!restored.ok) throw new Error("Restore failed")
    expect(restored.data.comments).toHaveLength(20)
    expect(restored.data.commentCount).toBe(55)
  })

  it("generates globally unique, non-reused TASK-xxx keys safely under concurrent creation", async () => {
    const userA = await createUser("conc-a")
    const userB = await createUser("conc-b")

    const createdResults = await Promise.all([
      ...Array.from({ length: 6 }, (_, i) =>
        createTask(prisma, userA.id, { title: `User A task ${i}` })
      ),
      ...Array.from({ length: 6 }, (_, i) =>
        createTask(prisma, userB.id, { title: `User B task ${i}` })
      ),
    ])

    const keys = createdResults.map((res) => {
      expect(res.ok).toBe(true)
      if (!res.ok) throw new Error("Expected create to succeed")
      expect(res.data.ticketKey).toMatch(/^TASK-\d{3,}$/)
      expect(res.data.version).toBe(1)
      return res.data.ticketKey
    })

    expect(new Set(keys).size).toBe(12)

    // Deleting or rolling back never causes numbers to be reused
    const numbers = createdResults.map((r) => (r.ok ? r.data.ticketNumber : 0))
    const maxNum = Math.max(...numbers)
    await prisma.task.deleteMany({ where: { ownerId: userB.id } })

    const afterDelete = await createTask(prisma, userA.id, {
      title: "After deletion",
    })
    expect(afterDelete.ok).toBe(true)
    if (afterDelete.ok) {
      expect(afterDelete.data.ticketNumber).toBeGreaterThan(maxNum)
    }
  })

  it("enforces strict owner isolation across reads, mutations, and admin role", async () => {
    const owner = await createUser("iso-owner", "user")
    const existingAdmin = await prisma.user.findFirst({
      where: { role: "admin" },
      select: { id: true },
    })
    const adminUser = existingAdmin ?? (await createUser("iso-admin", "admin"))
    const otherUser = await createUser("iso-other", "user")

    const created = await createTask(prisma, owner.id, {
      title: "Private ticket",
      description: "Secret notes",
      labels: ["PrivateLabel"],
    })
    expect(created.ok).toBe(true)
    if (!created.ok) throw new Error("Failed to create task")
    const task = created.data

    const itemRes = await addChecklistItem(prisma, owner.id, task.id, {
      title: "Secret checklist item",
      expectedVersion: 1,
    })
    expect(itemRes.ok).toBe(true)
    if (!itemRes.ok) throw new Error("Failed to add checklist")

    // Both non-owner user and admin role get null/empty/NOT_FOUND
    for (const actorId of [otherUser.id, adminUser.id]) {
      expect(await getTaskById(prisma, actorId, task.id)).toBeNull()
      expect(await getTaskByKey(prisma, actorId, task.ticketKey)).toBeNull()
      expect(await listTaskHistory(prisma, actorId, task.id)).toBeNull()
      expect(await listTaskLabels(prisma, actorId)).not.toContain(
        "PrivateLabel"
      )
      expect(
        (await listTasks(prisma, actorId, { q: task.ticketKey })).items
      ).toHaveLength(0)
      expect(
        (await getTaskBoard(prisma, actorId, { q: task.ticketKey })).columns
          .to_do.total
      ).toBe(0)
      expect(
        (await getTodayTasksSummary(prisma, actorId)).overdue.items.map(
          (i) => i.id
        )
      ).not.toContain(task.id)

      expect(
        await updateTask(prisma, actorId, task.id, {
          title: "Hijacked",
          expectedVersion: 2,
        })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await changeTaskStatus(prisma, actorId, task.id, {
          status: "done",
          expectedVersion: 2,
        })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await archiveTask(prisma, actorId, task.id, { expectedVersion: 2 })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await addChecklistItem(prisma, actorId, task.id, {
          title: "Hijack item",
          expectedVersion: 2,
        })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await toggleChecklistItem(
          prisma,
          actorId,
          task.id,
          itemRes.data.item.id,
          { completed: true, expectedVersion: 2 }
        )
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await deleteChecklistItem(
          prisma,
          actorId,
          task.id,
          itemRes.data.item.id,
          { expectedVersion: 2 }
        )
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await addTaskComment(prisma, actorId, task.id, {
          body: "Hijack comment",
          expectedVersion: 2,
        })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
    }

    const intact = await getTaskById(prisma, owner.id, task.id)
    expect(intact?.title).toBe("Private ticket")
    expect(intact?.version).toBe(2)
    expect(intact?.comments).toHaveLength(0)
  })

  it("enforces expectedVersion on concurrent mutations and writes no audit entry on conflict or rollback", async () => {
    const owner = await createUser("version-owner")
    const created = await createTask(prisma, owner.id, {
      title: "Initial title",
      status: "to_do",
    })
    if (!created.ok) throw new Error("Failed to create task")
    const taskId = created.data.id

    // Two concurrent updates racing on expectedVersion = 1
    const [resA, resB] = await Promise.all([
      updateTask(prisma, owner.id, taskId, {
        title: "Update A",
        expectedVersion: 1,
      }),
      updateTask(prisma, owner.id, taskId, {
        title: "Update B",
        expectedVersion: 1,
      }),
    ])

    const successes = [resA, resB].filter((r) => r.ok)
    const conflicts = [resA, resB].filter((r) => !r.ok && r.code === "CONFLICT")
    expect(successes).toHaveLength(1)
    expect(conflicts).toHaveLength(1)
    if (!conflicts[0].ok && conflicts[0].code === "CONFLICT") {
      expect(conflicts[0].reason).toBe("VERSION_MISMATCH")
      expect(conflicts[0].currentVersion).toBe(2)
    }

    // Stale changeTaskStatus, checklist, comment all reject CONFLICT without audit
    expect(
      await changeTaskStatus(prisma, owner.id, taskId, {
        status: "done",
        expectedVersion: 1,
      })
    ).toEqual({
      ok: false,
      code: "CONFLICT",
      reason: "VERSION_MISMATCH",
      currentVersion: 2,
    })

    expect(
      await addTaskComment(prisma, owner.id, taskId, {
        body: "Stale comment",
        expectedVersion: 1,
      })
    ).toEqual({
      ok: false,
      code: "CONFLICT",
      reason: "VERSION_MISMATCH",
      currentVersion: 2,
    })

    const detail = await getTaskById(prisma, owner.id, taskId)
    expect(detail?.version).toBe(2)
    expect(detail?.comments).toHaveLength(0)
    // Only "created" + 1 winning "field_changed" entry
    expect(detail?.history.total).toBe(2)

    // Transaction rollback leaves neither task update nor audit
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.task.update({
          where: { id: taskId },
          data: { title: "Should rollback", version: 99 },
        })
        await tx.taskHistory.create({
          data: {
            taskId,
            actorId: owner.id,
            action: "field_changed",
            field: "title",
            oldValue: "x",
            newValue: "Should rollback",
          },
        })
        throw new Error("FORCED_ROLLBACK")
      })
    ).rejects.toThrow("FORCED_ROLLBACK")

    const afterRollback = await getTaskById(prisma, owner.id, taskId)
    expect(afterRollback?.version).toBe(2)
    expect(afterRollback?.history.total).toBe(2)
    expect(afterRollback?.title).not.toBe("Should rollback")
  })

  it("supports archive and restore while preserving content and blocking mutations when archived", async () => {
    const owner = await createUser("archive-owner")
    const created = await createTask(prisma, owner.id, {
      title: "Archive candidate",
      description: "Keep this description",
      dueDate: "2026-11-11",
      labels: ["Ops"],
    })
    if (!created.ok) throw new Error("Failed to create task")
    const taskId = created.data.id

    const itemRes = await addChecklistItem(prisma, owner.id, taskId, {
      title: "Step 1",
      expectedVersion: 1,
    })
    if (!itemRes.ok) throw new Error("Failed to add checklist")

    const commentRes = await addTaskComment(prisma, owner.id, taskId, {
      body: "Keep this comment",
      expectedVersion: itemRes.data.version,
    })
    if (!commentRes.ok) throw new Error("Failed to add comment")

    const archived = await archiveTask(prisma, owner.id, taskId, {
      expectedVersion: commentRes.data.version,
    })
    expect(archived.ok).toBe(true)
    if (!archived.ok) throw new Error("Failed to archive")
    expect(archived.data.archivedAt).not.toBeNull()
    expect(archived.data.version).toBe(4)

    // Hidden from active list & board & home, visible in archived list
    expect(
      (await listTasks(prisma, owner.id, { archive: "active" })).total
    ).toBe(0)
    expect(
      (await listTasks(prisma, owner.id, { archive: "archived" })).total
    ).toBe(1)

    // Mutations rejected while archived
    expect(
      await updateTask(prisma, owner.id, taskId, {
        title: "Edit while archived",
        expectedVersion: 4,
      })
    ).toEqual({
      ok: false,
      code: "CONFLICT",
      reason: "ARCHIVED",
      currentVersion: 4,
    })
    expect(
      await addTaskComment(prisma, owner.id, taskId, {
        body: "Comment while archived",
        expectedVersion: 4,
      })
    ).toEqual({
      ok: false,
      code: "CONFLICT",
      reason: "ARCHIVED",
      currentVersion: 4,
    })
    expect(
      await toggleChecklistItem(
        prisma,
        owner.id,
        taskId,
        itemRes.data.item.id,
        { completed: true, expectedVersion: 4 }
      )
    ).toEqual({
      ok: false,
      code: "CONFLICT",
      reason: "ARCHIVED",
      currentVersion: 4,
    })

    // Restoring brings it back with all content intact
    const restored = await restoreTask(prisma, owner.id, taskId, {
      expectedVersion: 4,
    })
    expect(restored.ok).toBe(true)
    if (!restored.ok) throw new Error("Failed to restore")
    expect(restored.data.archivedAt).toBeNull()
    expect(restored.data.version).toBe(5)
    expect(restored.data.description).toBe("Keep this description")
    expect(restored.data.dueDate).toBe("2026-11-11")
    expect(restored.data.labels).toEqual(["Ops"])
    expect(restored.data.checklist).toHaveLength(1)
    expect(restored.data.comments).toHaveLength(1)
    expect(restored.data.history.items.map((h) => h.action)).toContain(
      "archived"
    )
    expect(restored.data.history.items.map((h) => h.action)).toContain(
      "restored"
    )
  })

  it("supports checklist lifecycle, 100-item limit, and date-only updates", async () => {
    const owner = await createUser("checklist-owner")
    const created = await createTask(prisma, owner.id, {
      title: "Checklist stress test",
      dueDate: "2024-02-29",
    })
    if (!created.ok) throw new Error("Failed to create task")
    let version = created.data.version
    const taskId = created.data.id

    expect(created.data.dueDate).toBe("2024-02-29")

    // Add 100 items
    let lastItemId = ""
    for (let i = 1; i <= TASK_CHECKLIST_MAX_ITEMS; i++) {
      const res = await addChecklistItem(prisma, owner.id, taskId, {
        title: `Item ${i}`,
        expectedVersion: version,
      })
      expect(res.ok).toBe(true)
      if (!res.ok) throw new Error("Unexpected checklist failure")
      version = res.data.version
      lastItemId = res.data.item.id
    }

    // 101st item fails validation
    const overLimit = await addChecklistItem(prisma, owner.id, taskId, {
      title: "Item 101",
      expectedVersion: version,
    })
    expect(overLimit.ok).toBe(false)
    if (!overLimit.ok) {
      expect(overLimit.code).toBe("VALIDATION")
    }

    // Update & toggle & delete checklist item
    const renamed = await updateChecklistItem(
      prisma,
      owner.id,
      taskId,
      lastItemId,
      { title: "Item 100 renamed", completed: true, expectedVersion: version }
    )
    expect(renamed.ok).toBe(true)
    if (!renamed.ok) throw new Error("Failed to update item")
    version = renamed.data.version

    const deleted = await deleteChecklistItem(
      prisma,
      owner.id,
      taskId,
      lastItemId,
      { expectedVersion: version }
    )
    expect(deleted.ok).toBe(true)
    if (!deleted.ok) throw new Error("Failed to delete item")
    version = deleted.data.version

    // Clear dueDate to null
    const cleared = await updateTask(prisma, owner.id, taskId, {
      dueDate: null,
      labels: ["Alpha", "Beta"],
      expectedVersion: version,
    })
    expect(cleared.ok).toBe(true)
    if (cleared.ok) {
      expect(cleared.data.dueDate).toBeNull()
      expect(cleared.data.labels).toEqual(["Alpha", "Beta"])
      expect(cleared.data.checklistTotal).toBe(99)
    }
  })

  it("applies attention=overdue|today|in_progress before count/pagination and keeps Home groups disjoint", async () => {
    const owner = await createUser("home-owner")
    const todayDate = "2026-11-11"

    // Seed 6 overdue (including one in_progress with past due date -> must stay in overdue only!)
    for (let i = 1; i <= 6; i++) {
      await createTask(prisma, owner.id, {
        title: `Overdue ${i}`,
        status: i === 1 ? "in_progress" : "to_do",
        priority: i === 6 ? "urgent" : "medium",
        dueDate: `2026-11-0${i}`,
      })
    }

    // Seed 6 due today (including one in_progress with dueDate === today -> must stay in today only!)
    for (let i = 1; i <= 6; i++) {
      await createTask(prisma, owner.id, {
        title: `Today ${i}`,
        status: i === 1 ? "in_progress" : "backlog",
        priority: i <= 2 ? "urgent" : "low",
        dueDate: todayDate,
      })
    }

    // Seed 7 pure in_progress (no dueDate or future dueDate)
    for (let i = 1; i <= 7; i++) {
      await createTask(prisma, owner.id, {
        title: `InProgress ${i}`,
        status: "in_progress",
        dueDate: i % 2 === 0 ? "2026-11-15" : null,
      })
    }

    // Done & archived items with overdue/today dueDate must be excluded everywhere
    await createTask(prisma, owner.id, {
      title: "Done overdue",
      status: "done",
      dueDate: "2026-11-01",
    })
    const toArchive = await createTask(prisma, owner.id, {
      title: "Archived today",
      status: "in_progress",
      dueDate: todayDate,
    })
    if (!toArchive.ok) throw new Error("Failed to create archive task")
    await archiveTask(prisma, owner.id, toArchive.data.id, {
      expectedVersion: 1,
    })

    const summary = await getTodayTasksSummary(prisma, owner.id, {
      todayDate,
    })
    expect(summary.todayDate).toBe(todayDate)
    expect(summary.hasAnyTickets).toBe(true)
    expect(summary.overdue.total).toBe(6)
    expect(summary.overdue.items).toHaveLength(5)
    expect(summary.today.total).toBe(6)
    expect(summary.today.items).toHaveLength(5)
    expect(summary.inProgress.total).toBe(7)
    expect(summary.inProgress.items).toHaveLength(5)

    // Overdue sorted dueDate asc
    expect(summary.overdue.items[0].dueDate).toBe("2026-11-01")
    // Today sorted priority desc
    expect(summary.today.items[0].priority).toBe("urgent")

    // Verify attention filters in listTasks match totals and paginate BEFORE slicing
    const listInProgressP1 = await listTasks(prisma, owner.id, {
      attention: "in_progress",
      todayDate,
      page: 1,
      pageSize: 4,
    })
    const listInProgressP2 = await listTasks(prisma, owner.id, {
      attention: "in_progress",
      todayDate,
      page: 2,
      pageSize: 4,
    })
    expect(listInProgressP1.total).toBe(7)
    expect(listInProgressP1.items).toHaveLength(4)
    expect(listInProgressP2.items).toHaveLength(3)

    const allInProgressTitles = [
      ...listInProgressP1.items,
      ...listInProgressP2.items,
    ].map((t) => t.title)
    for (const title of allInProgressTitles) {
      expect(title.startsWith("InProgress")).toBe(true)
    }

    // Empty user check
    const emptyUser = await createUser("home-empty")
    const emptySummary = await getTodayTasksSummary(prisma, emptyUser.id, {
      todayDate,
    })
    expect(emptySummary.hasAnyTickets).toBe(false)
    expect(emptySummary.overdue.total).toBe(0)
  })

  it("caps list pageSize at 50 and loads board columns independently", async () => {
    const owner = await createUser("board-owner")

    // Create 25 in_review tasks and 3 to_do tasks
    for (let i = 1; i <= 25; i++) {
      await createTask(prisma, owner.id, {
        title: `Review item ${i}`,
        status: "in_review",
        labels: i % 2 === 0 ? ["QA"] : [],
      })
    }
    for (let i = 1; i <= 3; i++) {
      await createTask(prisma, owner.id, {
        title: `Todo item ${i}`,
        status: "to_do",
      })
    }

    // Requesting pageSize > 50 is clamped to 50
    const listRes = await listTasks(prisma, owner.id, { pageSize: 200 })
    expect(listRes.pageSize).toBe(TASK_LIST_MAX_PAGE_SIZE)
    expect(listRes.total).toBe(28)

    // Board column has real total (25) even with pageSize 20, and page 2 gets remaining 5
    const board = await getTaskBoard(prisma, owner.id, {}, 20)
    expect(board.columns.in_review.total).toBe(25)
    expect(board.columns.in_review.items).toHaveLength(20)
    expect(board.columns.in_review.hasMore).toBe(true)
    expect(board.columns.to_do.total).toBe(3)
    expect(board.columns.to_do.hasMore).toBe(false)

    const colPage2 = await listTaskBoardColumn(
      prisma,
      owner.id,
      "in_review",
      {},
      2,
      20
    )
    expect(colPage2.items).toHaveLength(5)
    expect(colPage2.hasMore).toBe(false)

    // Case-insensitive label filter & listTaskLabels
    expect(await listTaskLabels(prisma, owner.id)).toEqual(["QA"])
    const qaList = await listTasks(prisma, owner.id, { label: "qa" })
    expect(qaList.total).toBe(12)
  })
})
