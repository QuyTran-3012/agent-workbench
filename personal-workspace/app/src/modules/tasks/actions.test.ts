import { randomUUID } from "node:crypto"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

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

import TasksPage from "@/app/(app)/tasks/page"
import { setModule } from "@/modules/access/user-modules"
import { prisma } from "@/server/db"

import { requireTasksUser } from "./access"
import {
  addChecklistItemAction,
  addTaskCommentAction,
  archiveTaskAction,
  changeTaskStatusAction,
  createTaskAction,
  deleteChecklistItemAction,
  getTaskByIdAction,
  getTaskByKeyAction,
  listTaskBoardColumnAction,
  listTaskCommentsAction,
  listTaskHistoryAction,
  restoreTaskAction,
  toggleChecklistItemAction,
  updateChecklistItemAction,
  updateTaskAction,
} from "./actions"
import {
  getTaskBoardForUser,
  getTodayTasksSummaryForUser,
  listTaskLabelsForUser,
  listTasksForUser,
} from "./service"
import type {
  AddTaskCommentInput,
  CreateTaskInput,
  UpdateTaskInput,
} from "./types"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `tasks-act-${randomUUID()}`
const email = (suffix: string) => `${prefix}-${suffix}@example.test`

describe.skipIf(!enabled)(
  "Tasks server actions, module access, and isolation (isolated test database)",
  () => {
    const createdUserIds: string[] = []

    async function createTestUser(options: {
      suffix: string
      name: string
      role?: "user" | "admin"
      banned?: boolean
      enableTasks?: boolean
    }) {
      const id = `${prefix}-${options.suffix}`
      await prisma.user.create({
        data: {
          id,
          name: options.name,
          email: email(options.suffix),
          role: options.role ?? "user",
          banned: options.banned ?? false,
        },
      })
      createdUserIds.push(id)

      if (options.enableTasks) {
        await setModule(id, "tasks", true)
      }

      return { id, name: options.name }
    }

    function actAs(user: { id: string; banned?: boolean } | null) {
      if (!user) {
        mocks.getSession.mockResolvedValue(null)
        return
      }
      mocks.getSession.mockResolvedValue({
        user: { id: user.id, banned: user.banned ?? false },
      })
    }

    beforeAll(() => {
      if (
        new URL(process.env.DATABASE_URL!).pathname !==
        "/personal_workspace_test"
      ) {
        throw new Error("TEST_DATABASE_REQUIRED")
      }
    })

    beforeEach(() => {
      vi.clearAllMocks()
      mocks.getSession.mockResolvedValue(null)
    })

    afterEach(async () => {
      if (createdUserIds.length > 0) {
        const ids = createdUserIds.splice(0, createdUserIds.length)
        await prisma.user.deleteMany({
          where: { id: { in: ids } },
        })
      }
    })

    afterAll(async () => {
      await prisma.user.deleteMany({
        where: { email: { startsWith: prefix } },
      })
    })

    it("rejects unauthenticated callers with FORBIDDEN before validation or DB access", async () => {
      actAs(null)

      const invalidCreate = { title: "" } as CreateTaskInput
      const resCreate = await createTaskAction(invalidCreate)
      const resUpdate = await updateTaskAction("missing-id", {
        expectedVersion: 1,
        title: "Updated",
      })
      const resStatus = await changeTaskStatusAction("missing-id", {
        status: "done",
        expectedVersion: 1,
      })
      const resArchive = await archiveTaskAction("missing-id", {
        expectedVersion: 1,
      })
      const resRestore = await restoreTaskAction("missing-id", {
        expectedVersion: 1,
      })
      const resAddCheck = await addChecklistItemAction("missing-id", {
        title: "Step",
        expectedVersion: 1,
      })
      const resUpdateCheck = await updateChecklistItemAction(
        "missing-id",
        "item-id",
        { title: "Step 2", expectedVersion: 1 }
      )
      const resToggleCheck = await toggleChecklistItemAction(
        "missing-id",
        "item-id",
        { completed: true, expectedVersion: 1 }
      )
      const resDeleteCheck = await deleteChecklistItemAction(
        "missing-id",
        "item-id",
        { expectedVersion: 1 }
      )
      const resComment = await addTaskCommentAction("missing-id", {
        body: "Hello",
        expectedVersion: 1,
      })
      const resById = await getTaskByIdAction("missing-id")
      const resByKey = await getTaskByKeyAction("TASK-001")
      const resComments = await listTaskCommentsAction("missing-id")
      const resHistory = await listTaskHistoryAction("missing-id")
      const resBoardCol = await listTaskBoardColumnAction({ status: "to_do" })

      for (const res of [
        resCreate,
        resUpdate,
        resStatus,
        resArchive,
        resRestore,
        resAddCheck,
        resUpdateCheck,
        resToggleCheck,
        resDeleteCheck,
        resComment,
        resById,
        resByKey,
        resComments,
        resHistory,
        resBoardCol,
      ]) {
        expect(res).toEqual({
          ok: false,
          code: "FORBIDDEN",
          message: "TASKS_ACCESS_DENIED",
        })
      }

      expect(mocks.revalidatePath).not.toHaveBeenCalled()
      await expect(requireTasksUser()).rejects.toThrow("NEXT_REDIRECT:/sign-in")
    })

    it("denies signed-in users without the tasks module and stops immediately when revoked mid-flow", async () => {
      const noModuleUser = await createTestUser({
        suffix: "no-mod",
        name: "No Module User",
        enableTasks: false,
      })

      actAs(noModuleUser)
      expect(await createTaskAction({ title: "Should fail" })).toEqual({
        ok: false,
        code: "FORBIDDEN",
        message: "TASKS_ACCESS_DENIED",
      })
      expect(await listTasksForUser()).toEqual({
        ok: false,
        code: "FORBIDDEN",
        message: "TASKS_ACCESS_DENIED",
      })
      await expect(requireTasksUser()).rejects.toThrow("NEXT_NOT_FOUND")
      expect(mocks.revalidatePath).not.toHaveBeenCalled()

      // Enable tasks module -> actions work
      await setModule(noModuleUser.id, "tasks", true)
      const created = await createTaskAction({ title: "Allowed once enabled" })
      expect(created.ok).toBe(true)
      if (!created.ok) throw new Error("Expected task creation to succeed")

      // Revoke mid-flow -> immediate next actions fail cleanly
      await setModule(noModuleUser.id, "tasks", false)
      mocks.revalidatePath.mockClear()

      expect(
        await updateTaskAction(created.data.id, {
          expectedVersion: created.data.version,
          title: "After revoke",
        })
      ).toEqual({
        ok: false,
        code: "FORBIDDEN",
        message: "TASKS_ACCESS_DENIED",
      })
      expect(await getTaskByIdAction(created.data.id)).toEqual({
        ok: false,
        code: "FORBIDDEN",
        message: "TASKS_ACCESS_DENIED",
      })
      expect(mocks.revalidatePath).not.toHaveBeenCalled()

      const stored = await prisma.task.findUnique({
        where: { id: created.data.id },
        select: { title: true, version: true },
      })
      expect(stored).toEqual({ title: "Allowed once enabled", version: 1 })
    })

    it("rejects banned accounts even when tasks module is enabled", async () => {
      const bannedUser = await createTestUser({
        suffix: "banned",
        name: "Banned User",
        banned: true,
        enableTasks: true,
      })

      actAs(bannedUser)
      expect(await createTaskAction({ title: "Blocked" })).toEqual({
        ok: false,
        code: "FORBIDDEN",
        message: "TASKS_ACCESS_DENIED",
      })
      expect(await getTodayTasksSummaryForUser()).toEqual({
        ok: false,
        code: "FORBIDDEN",
        message: "TASKS_ACCESS_DENIED",
      })
      expect(mocks.revalidatePath).not.toHaveBeenCalled()
    })

    it("ignores spoofed ownerId, actorId, ticketNumber, version, timestamps, and injected history", async () => {
      const owner = await createTestUser({
        suffix: "spoof-owner",
        name: "Real Owner",
        enableTasks: true,
      })
      const victim = await createTestUser({
        suffix: "spoof-victim",
        name: "Other Owner",
        enableTasks: true,
      })

      actAs(owner)
      const spoofedCreate = {
        title: "Spoof-resistant task",
        ownerId: victim.id,
        actorId: victim.id,
        ticketNumber: 99999,
        ticketKey: "TASK-99999",
        version: 42,
        createdAt: "1999-01-01T00:00:00.000Z",
        updatedAt: "1999-01-01T00:00:00.000Z",
        history: [{ action: "forged" }],
      } as unknown as CreateTaskInput

      const created = await createTaskAction(spoofedCreate)
      expect(created.ok).toBe(true)
      if (!created.ok) throw new Error("Expected task create success")

      expect(created.data.ownerId).toBe(owner.id)
      expect(created.data.version).toBe(1)
      expect(created.data.ticketNumber).not.toBe(99999)
      expect(created.data.history.items).toHaveLength(1)
      expect(created.data.history.items[0].actorId).toBe(owner.id)
      expect(created.data.history.items[0].action).toBe("created")
      expect(created.data.createdAt.startsWith("1999-")).toBe(false)

      const spoofedUpdate = {
        expectedVersion: 1,
        title: "Legitimate update",
        ownerId: victim.id,
        actorId: victim.id,
        updatedAt: "1999-01-01T00:00:00.000Z",
        ticketNumber: 88888,
      } as unknown as UpdateTaskInput

      const updated = await updateTaskAction(created.data.id, spoofedUpdate)
      expect(updated.ok).toBe(true)
      if (!updated.ok) throw new Error("Expected update success")
      expect(updated.data.ownerId).toBe(owner.id)
      expect(updated.data.version).toBe(2)

      const spoofedComment = {
        expectedVersion: 2,
        body: "Comment body",
        authorId: victim.id,
        ownerId: victim.id,
        createdAt: "1999-01-01T00:00:00.000Z",
      } as unknown as AddTaskCommentInput

      const commentRes = await addTaskCommentAction(
        created.data.id,
        spoofedComment
      )
      expect(commentRes.ok).toBe(true)
      if (!commentRes.ok) throw new Error("Expected comment success")
      expect(commentRes.data.comment.authorId).toBe(owner.id)
      expect(commentRes.data.comment.createdAt.startsWith("1999-")).toBe(false)

      // Victim sees zero tasks
      actAs(victim)
      const victimList = await listTasksForUser()
      expect(victimList.ok).toBe(true)
      if (victimList.ok) {
        expect(victimList.data.total).toBe(0)
      }
    })

    it("enforces owner isolation even against admin users", async () => {
      const owner = await createTestUser({
        suffix: "iso-owner",
        name: "Ticket Owner",
        enableTasks: true,
      })
      const admin = await createTestUser({
        suffix: "iso-admin",
        name: "Workspace Admin",
        role: "admin",
        enableTasks: false, // Admin can access own module without flag, still cannot touch owner's tickets
      })

      actAs(owner)
      const created = await createTaskAction({ title: "Private owner ticket" })
      expect(created.ok).toBe(true)
      if (!created.ok) throw new Error("Expected owner task creation")

      const itemRes = await addChecklistItemAction(created.data.id, {
        title: "Owner step",
        expectedVersion: 1,
      })
      expect(itemRes.ok).toBe(true)
      if (!itemRes.ok) throw new Error("Expected owner checklist creation")

      // Switch session to admin
      actAs(admin)
      mocks.revalidatePath.mockClear()

      // Admin can access admin's own empty board/list/summary
      const adminList = await listTasksForUser()
      expect(adminList.ok).toBe(true)
      if (adminList.ok) {
        expect(adminList.data.items.map((t) => t.id)).not.toContain(
          created.data.id
        )
      }
      const adminBoard = await getTaskBoardForUser()
      expect(adminBoard.ok).toBe(true)

      // Admin cannot read or mutate owner's ticket
      expect(await getTaskByIdAction(created.data.id)).toEqual({
        ok: false,
        code: "NOT_FOUND",
      })
      expect(await getTaskByKeyAction(created.data.ticketKey)).toEqual({
        ok: false,
        code: "NOT_FOUND",
      })
      expect(await listTaskCommentsAction(created.data.id)).toEqual({
        ok: false,
        code: "NOT_FOUND",
      })
      expect(await listTaskHistoryAction(created.data.id)).toEqual({
        ok: false,
        code: "NOT_FOUND",
      })
      expect(
        await updateTaskAction(created.data.id, {
          expectedVersion: 2,
          title: "Admin hijack",
        })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await changeTaskStatusAction(created.data.id, {
          expectedVersion: 2,
          status: "done",
        })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await archiveTaskAction(created.data.id, { expectedVersion: 2 })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await restoreTaskAction(created.data.id, { expectedVersion: 2 })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await addChecklistItemAction(created.data.id, {
          title: "Hijack step",
          expectedVersion: 2,
        })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await updateChecklistItemAction(created.data.id, itemRes.data.item.id, {
          title: "Hijack step 2",
          expectedVersion: 2,
        })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await toggleChecklistItemAction(created.data.id, itemRes.data.item.id, {
          completed: true,
          expectedVersion: 2,
        })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await deleteChecklistItemAction(created.data.id, itemRes.data.item.id, {
          expectedVersion: 2,
        })
      ).toEqual({ ok: false, code: "NOT_FOUND" })
      expect(
        await addTaskCommentAction(created.data.id, {
          body: "Admin peek",
          expectedVersion: 2,
        })
      ).toEqual({ ok: false, code: "NOT_FOUND" })

      expect(mocks.revalidatePath).not.toHaveBeenCalled()
    })

    it("returns VALIDATION, VERSION_MISMATCH, ARCHIVED conflicts, and calls revalidatePath on success", async () => {
      const owner = await createTestUser({
        suffix: "lifecycle",
        name: "Lifecycle Owner",
        enableTasks: true,
      })

      actAs(owner)

      const badTitle = await createTaskAction({ title: "   " })
      expect(badTitle.ok).toBe(false)
      if (!badTitle.ok) {
        expect(badTitle.code).toBe("VALIDATION")
      }

      const badDate = await createTaskAction({
        title: "Bad date",
        dueDate: "0000-01-01",
      })
      expect(badDate.ok).toBe(false)
      if (!badDate.ok) {
        expect(badDate.code).toBe("VALIDATION")
      }

      const badKey = await getTaskByKeyAction("INVALID-KEY")
      expect(badKey.ok).toBe(false)
      if (!badKey.ok) {
        expect(badKey.code).toBe("VALIDATION")
      }

      const badCommentPage = await listTaskCommentsAction("task-1", {
        page: 0,
        pageSize: 999,
      })
      expect(badCommentPage.ok).toBe(false)
      if (!badCommentPage.ok) {
        expect(badCommentPage.code).toBe("VALIDATION")
      }

      expect(mocks.revalidatePath).not.toHaveBeenCalled()

      // Successful create revalidates /, /tasks, /tasks/TASK-xxx
      const created = await createTaskAction({
        title: "Initial task",
        labels: ["Work", "work"],
      })
      expect(created.ok).toBe(true)
      if (!created.ok) throw new Error("Expected create success")
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/")
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/tasks")
      expect(mocks.revalidatePath).toHaveBeenCalledWith(
        `/tasks/${created.data.ticketKey}`
      )

      // Update succeeds -> version 2
      mocks.revalidatePath.mockClear()
      const updated = await updateTaskAction(created.data.id, {
        expectedVersion: 1,
        title: "Updated task",
      })
      expect(updated.ok).toBe(true)
      if (!updated.ok) throw new Error("Expected update success")
      expect(updated.data.version).toBe(2)
      expect(mocks.revalidatePath).toHaveBeenCalledWith(
        `/tasks/${created.data.ticketKey}`
      )

      // Stale expectedVersion -> CONFLICT VERSION_MISMATCH, no revalidate
      mocks.revalidatePath.mockClear()
      const conflict = await changeTaskStatusAction(created.data.id, {
        expectedVersion: 1,
        status: "done",
      })
      expect(conflict).toEqual({
        ok: false,
        code: "CONFLICT",
        reason: "VERSION_MISMATCH",
        currentVersion: 2,
      })
      expect(mocks.revalidatePath).not.toHaveBeenCalled()

      // Archive -> archived conflict on mutation -> restore -> works again
      const archived = await archiveTaskAction(created.data.id, {
        expectedVersion: 2,
      })
      expect(archived.ok).toBe(true)
      if (!archived.ok) throw new Error("Expected archive success")
      expect(archived.data.version).toBe(3)

      mocks.revalidatePath.mockClear()
      const editWhileArchived = await addTaskCommentAction(created.data.id, {
        body: "Blocked",
        expectedVersion: 3,
      })
      expect(editWhileArchived).toEqual({
        ok: false,
        code: "CONFLICT",
        reason: "ARCHIVED",
        currentVersion: 3,
      })
      expect(mocks.revalidatePath).not.toHaveBeenCalled()

      const restored = await restoreTaskAction(created.data.id, {
        expectedVersion: 3,
      })
      expect(restored.ok).toBe(true)
      if (!restored.ok) throw new Error("Expected restore success")
      expect(restored.data.version).toBe(4)

      // Checklist + comment actions revalidate /, /tasks, and detail page route
      mocks.revalidatePath.mockClear()
      const checkAdd = await addChecklistItemAction(created.data.id, {
        title: "First step",
        expectedVersion: 4,
      })
      expect(checkAdd.ok).toBe(true)
      if (!checkAdd.ok) throw new Error("Expected checklist add success")
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/")
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/tasks")
      expect(mocks.revalidatePath).toHaveBeenCalledWith(
        "/tasks/[ticketKey]",
        "page"
      )

      const checkUpdate = await updateChecklistItemAction(
        created.data.id,
        checkAdd.data.item.id,
        {
          title: "Renamed step",
          expectedVersion: checkAdd.data.version,
        }
      )
      expect(checkUpdate.ok).toBe(true)
      if (!checkUpdate.ok) throw new Error("Expected checklist update success")

      const checkToggle = await toggleChecklistItemAction(
        created.data.id,
        checkAdd.data.item.id,
        {
          completed: true,
          expectedVersion: checkUpdate.data.version,
        }
      )
      expect(checkToggle.ok).toBe(true)
      if (!checkToggle.ok) throw new Error("Expected checklist toggle success")

      const checkDelete = await deleteChecklistItemAction(
        created.data.id,
        checkAdd.data.item.id,
        {
          expectedVersion: checkToggle.data.version,
        }
      )
      expect(checkDelete.ok).toBe(true)
      if (!checkDelete.ok) throw new Error("Expected checklist delete success")

      const labelsRes = await listTaskLabelsForUser()
      expect(labelsRes).toEqual({ ok: true, data: ["Work"] })

      const boardColRes = await listTaskBoardColumnAction({ status: "to_do" })
      expect(boardColRes.ok).toBe(true)
      if (boardColRes.ok) {
        expect(boardColRes.data.total).toBe(1)
      }

      const historyRes = await listTaskHistoryAction(created.data.id, {
        page: 1,
        pageSize: 10,
      })
      expect(historyRes.ok).toBe(true)
      if (historyRes.ok) {
        expect(historyRes.data.total).toBeGreaterThanOrEqual(5)
      }
    })

    it(
      "paginates comments through getTaskByKeyAction and listTaskCommentsAction without truncation",
      async () => {
        const owner = await createTestUser({
          suffix: "comment-pager",
          name: "Comment Pager",
          enableTasks: true,
        })

        actAs(owner)
        const created = await createTaskAction({
          title: "Ticket with 23 comments",
        })
        expect(created.ok).toBe(true)
        if (!created.ok) throw new Error("Expected task creation")

        let currentVersion = created.data.version
        for (let i = 1; i <= 23; i++) {
          const added = await addTaskCommentAction(created.data.id, {
            body: `Comment #${i}`,
            expectedVersion: currentVersion,
          })
          expect(added.ok).toBe(true)
          if (!added.ok) throw new Error(`Comment ${i} failed`)
          currentVersion = added.data.version
        }

        const detailPage1 = await getTaskByKeyAction(created.data.ticketKey)
        expect(detailPage1.ok).toBe(true)
        if (!detailPage1.ok) throw new Error("Expected detail success")

        expect(detailPage1.data.commentCount).toBe(23)
        expect(detailPage1.data.comments).toHaveLength(20)
        expect(detailPage1.data.commentsPagination).toEqual({
          total: 23,
          page: 1,
          pageSize: 20,
          totalPages: 2,
        })

        const page2 = await listTaskCommentsAction(created.data.id, {
          page: 2,
          pageSize: 20,
        })
        expect(page2.ok).toBe(true)
        if (!page2.ok) throw new Error("Expected page 2 success")

        expect(page2.data.page).toBe(2)
        expect(page2.data.total).toBe(23)
        expect(page2.data.totalPages).toBe(2)
        expect(page2.data.items).toHaveLength(3)

        const page1Ids = new Set(detailPage1.data.comments.map((c) => c.id))
        for (const item of page2.data.items) {
          expect(page1Ids.has(item.id)).toBe(false)
        }
      },
      15_000
    )

    it("enforces auth and renders real data in /tasks page route", async () => {
      actAs(null)
      await expect(
        TasksPage({ searchParams: Promise.resolve({}) })
      ).rejects.toThrow("NEXT_REDIRECT:/sign-in")

      const plainUser = await createTestUser({
        suffix: "page-user",
        name: "Page User",
        enableTasks: false,
      })

      actAs(plainUser)
      await expect(
        TasksPage({ searchParams: Promise.resolve({}) })
      ).rejects.toThrow("NEXT_NOT_FOUND")

      await setModule(plainUser.id, "tasks", true)
      const created = await createTaskAction({ title: "Visible on tasks route" })
      expect(created.ok).toBe(true)
      if (!created.ok) throw new Error("Expected task create")

      const element = await TasksPage({
        searchParams: Promise.resolve({
          page: "not-a-number",
          status: "invalid-status",
        }),
      })
      expect(JSON.stringify(element)).toContain(created.data.ticketKey)
      expect(JSON.stringify(element)).toContain("Visible on tasks route")
    })
  }
)
