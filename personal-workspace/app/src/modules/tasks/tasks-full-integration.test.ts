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
  createTaskAction,
  updateTaskAction,
  changeTaskStatusAction,
  addChecklistItemAction,
  toggleChecklistItemAction,
  addTaskCommentAction,
  archiveTaskAction,
  restoreTaskAction,
} from "./actions"
import {
  getTaskByKey,
  getTaskBoard,
  listTaskComments,
  listTaskHistory,
} from "./repository"
import { getTodayDateOnly } from "./date"
import { formatTicketKey } from "./types"
import { getTodayDashboardDataForUser } from "@/modules/today/service"
import { getStudioTodaySummaryForOwner } from "@/modules/studio/today-summary"

describe("T7 Full Lifecycle, Concurrency & Security Integration", () => {
  const runId = randomUUID().slice(0, 8)
  const userAEmail = `qa-a-${runId}@example.test`
  const userBEmail = `qa-b-${runId}@example.test`
  const adminEmail = `qa-admin-${runId}@example.test`

  let userA: { id: string; name: string; email: string; role: "user" | "admin"; banned: boolean | null; image: string | null }
  let userB: { id: string; name: string; email: string; role: "user" | "admin"; banned: boolean | null; image: string | null }
  let adminUser: { id: string; name: string; email: string; role: "user" | "admin"; banned: boolean | null; image: string | null }

  let taskId: string
  let ticketKey: string
  let currentVersion = 1

  beforeAll(async () => {
    // 1. Create test users in personal_workspace_test
    const uA = await prisma.user.create({
      data: {
        id: randomUUID(),
        name: "QA User A",
        email: userAEmail,
        role: "user",
        emailVerified: true,
      },
    })
    userA = { ...uA, role: "user" as const, banned: null, image: null }

    const uB = await prisma.user.create({
      data: {
        id: randomUUID(),
        name: "QA User B",
        email: userBEmail,
        role: "user",
        emailVerified: true,
      },
    })
    userB = { ...uB, role: "user" as const, banned: null, image: null }

    // Find existing admin or create if none exists (single admin rule)
    let uAdm = await prisma.user.findFirst({ where: { role: "admin" } })
    if (!uAdm) {
      uAdm = await prisma.user.create({
        data: {
          id: randomUUID(),
          name: "QA Admin",
          email: adminEmail,
          role: "admin",
          emailVerified: true,
        },
      })
    }
    adminUser = { ...uAdm, role: "admin" as const, banned: null, image: null }

    // Grant User A access to tasks and youtube (Studio)
    await prisma.userModule.createMany({
      data: [
        { userId: userA.id, module: "tasks" },
        { userId: userA.id, module: "youtube" },
      ],
    })
  })

  afterAll(async () => {
    if (userA?.id) {
      await prisma.task.deleteMany({ where: { ownerId: userA.id } })
      await prisma.studioJob.deleteMany({ where: { userId: userA.id } })
      await prisma.studioVideo.deleteMany({ where: { userId: userA.id } })
      await prisma.userModule.deleteMany({ where: { userId: userA.id } })
      await prisma.user.delete({ where: { id: userA.id } })
    }
    if (userB?.id) {
      await prisma.studioJob.deleteMany({ where: { userId: userB.id } })
      await prisma.studioVideo.deleteMany({ where: { userId: userB.id } })
      await prisma.userModule.deleteMany({ where: { userId: userB.id } })
      await prisma.user.delete({ where: { id: userB.id } })
    }
    if (adminUser?.id) {
      await prisma.studioJob.deleteMany({ where: { userId: adminUser.id } })
      await prisma.studioVideo.deleteMany({ where: { userId: adminUser.id } })
      if (adminUser.email === adminEmail) {
        await prisma.user.delete({ where: { id: adminUser.id } })
      }
    }
  })

  it("1. Tạo task mới qua action và truy vấn theo ticketKey", async () => {
    mocks.getSession.mockResolvedValue({ user: userA })

    const res = await createTaskAction({
      title: "T7 Integration Master Task",
      description: "Full integration test suite item",
      type: "task",
      priority: "urgent",
      dueDate: "2026-11-10", // Overdue
      labels: ["qa", "t7-core"],
    })

    expect(res.ok).toBe(true)
    if (!res.ok) return

    expect(res.data.id).toBeDefined()
    expect(res.data.ticketNumber).toBeGreaterThan(0)
    expect(res.data.ticketKey).toBe(formatTicketKey(res.data.ticketNumber))
    expect(res.data.version).toBe(1)
    expect(res.data.status).toBe("to_do")

    taskId = res.data.id
    ticketKey = res.data.ticketKey
    currentVersion = res.data.version

    // Truy vấn trực tiếp repository
    const found = await getTaskByKey(prisma, userA.id, ticketKey)
    expect(found).not.toBeNull()
    expect(found?.title).toBe("T7 Integration Master Task")
  })

  it("2. Cập nhật task và tăng version", async () => {
    mocks.getSession.mockResolvedValue({ user: userA })

    const updateRes = await updateTaskAction(taskId, {
      expectedVersion: currentVersion,
      title: "T7 Master Task Updated",
      priority: "high",
    })

    expect(updateRes.ok).toBe(true)
    if (!updateRes.ok) return

    expect(updateRes.data.title).toBe("T7 Master Task Updated")
    expect(updateRes.data.priority).toBe("high")
    expect(updateRes.data.version).toBe(currentVersion + 1)
    currentVersion = updateRes.data.version
  })

  it("3. Xung đột phiên bản 2 tab (Optimistic Concurrency Control)", async () => {
    mocks.getSession.mockResolvedValue({ user: userA })

    // Tab 2 gửi phiên bản cũ (stale version)
    const conflictRes = await updateTaskAction(taskId, {
      expectedVersion: currentVersion - 1, // Stale!
      title: "Tab 2 Stale Overwrite Attempt",
    })

    expect(conflictRes.ok).toBe(false)
    if (conflictRes.ok) return

    expect(conflictRes.code).toBe("CONFLICT")

    // Xác nhận DB không bị ghi đè
    const current = await getTaskByKey(prisma, userA.id, ticketKey)
    expect(current?.title).toBe("T7 Master Task Updated")
    expect(current?.version).toBe(currentVersion)
  })

  it("4. Chuyển trạng thái Kanban và kiểm tra phân bổ 5 cột", async () => {
    mocks.getSession.mockResolvedValue({ user: userA })

    const moveRes = await changeTaskStatusAction(taskId, {
      expectedVersion: currentVersion,
      status: "in_progress",
    })

    expect(moveRes.ok).toBe(true)
    if (!moveRes.ok) return

    expect(moveRes.data.status).toBe("in_progress")
    expect(moveRes.data.version).toBe(currentVersion + 1)
    currentVersion = moveRes.data.version

    // Tạo thêm 1 task ở to_do với due date là hôm nay
    const today = getTodayDateOnly()
    const task2Res = await createTaskAction({
      title: "T7 Second Task for Board",
      type: "bug",
      priority: "medium",
      status: "to_do",
      dueDate: today,
    })
    expect(task2Res.ok).toBe(true)

    const board = await getTaskBoard(prisma, userA.id, {})
    expect(board.columns.backlog.total).toBe(0)
    expect(board.columns.to_do.total).toBe(1)
    expect(board.columns.in_progress.total).toBe(1)
    expect(board.columns.in_review.total).toBe(0)
    expect(board.columns.done.total).toBe(0)
  })

  it("5. Checklist, bình luận nhiều trang và lịch sử", async () => {
    mocks.getSession.mockResolvedValue({ user: userA })

    const addChk = await addChecklistItemAction(taskId, {
      expectedVersion: currentVersion,
      title: "Item 1: Write integration suite",
    })
    expect(addChk.ok).toBe(true)
    if (!addChk.ok) return
    currentVersion = addChk.data.version

    const toggled = await toggleChecklistItemAction(taskId, addChk.data.item.id, {
      expectedVersion: currentVersion,
      completed: true,
    })
    expect(toggled.ok).toBe(true)
    if (!toggled.ok) return
    currentVersion = toggled.data.version

    // Thêm comments
    const c1 = await addTaskCommentAction(taskId, {
      expectedVersion: currentVersion,
      body: "Comment 1 for ticket",
    })
    expect(c1.ok).toBe(true)
    if (!c1.ok) return
    currentVersion = c1.data.version

    const c2 = await addTaskCommentAction(taskId, {
      expectedVersion: currentVersion,
      body: "Comment 2 for ticket",
    })
    expect(c2.ok).toBe(true)
    if (!c2.ok) return
    currentVersion = c2.data.version

    const commentsPage = await listTaskComments(prisma, userA.id, taskId, 1, 1)
    expect(commentsPage).not.toBeNull()
    expect(commentsPage?.total).toBe(2)
    expect(commentsPage?.items.length).toBe(1)
    expect(commentsPage?.totalPages).toBe(2)

    // Lịch sử biến động
    const history = await listTaskHistory(prisma, userA.id, taskId)
    expect(history).not.toBeNull()
    expect(history?.items.length).toBeGreaterThanOrEqual(2)
  })

  it("6. Lưu trữ (Archive) và Khôi phục (Restore)", async () => {
    mocks.getSession.mockResolvedValue({ user: userA })

    const archRes = await archiveTaskAction(taskId, {
      expectedVersion: currentVersion,
    })
    expect(archRes.ok).toBe(true)
    if (!archRes.ok) return
    currentVersion = archRes.data.version

    const boardActive = await getTaskBoard(prisma, userA.id, {})
    expect(boardActive.columns.in_progress.total).toBe(0)

    const restRes = await restoreTaskAction(taskId, {
      expectedVersion: currentVersion,
    })
    expect(restRes.ok).toBe(true)
    if (!restRes.ok) return
    currentVersion = restRes.data.version

    const boardRestored = await getTaskBoard(prisma, userA.id, {})
    expect(boardRestored.columns.in_progress.total).toBe(1)
  })

  it("7. Cách ly dữ liệu chéo tài khoản và bảo vệ Admin", async () => {
    // User B cố đọc ticket của User A
    const userBAccess = await getTaskByKey(prisma, userB.id, ticketKey)
    expect(userBAccess).toBeNull()

    // Admin cố đọc ticket của User A không sở hữu
    const adminAccess = await getTaskByKey(prisma, adminUser.id, ticketKey)
    expect(adminAccess).toBeNull()
  })

  it("8. Tổng hợp Hôm nay (Today Dashboard) và Studio adapter", async () => {
    mocks.getSession.mockResolvedValue({ user: userA })

    // Seed studio video và job
    const video = await prisma.studioVideo.create({
      data: {
        userId: userA.id,
        index: 1,
        name: "T7 Studio Test Video",
        pipeline: "standard",
        idea: "Testing today dashboard integration",
        style: "cinematic",
        aspect: "16:9",
        language: "vi",
        status: "draft",
      },
    })

    await prisma.studioJob.create({
      data: {
        userId: userA.id,
        videoId: video.id,
        lane: "default",
        type: "script_generate",
        status: "running",
        payload: {},
      },
    })

    const dashboard = await getTodayDashboardDataForUser("vi")

    expect(dashboard.tasksSource.hasAccess).toBe(true)
    expect(dashboard.tasksSource.data).toBeDefined()
    expect(dashboard.tasksSource.error).toBeUndefined()
    if (!dashboard.tasksSource.hasAccess || !dashboard.tasksSource.data) {
      throw new Error("Expected tasksSource to have access and data")
    }

    expect(dashboard.tasksSource.data.hasAnyTickets).toBe(true)
    // Task 1 overdue (dueDate: 2026-11-10)
    expect(dashboard.tasksSource.data.overdue.total).toBe(1)
    expect(dashboard.tasksSource.data.overdue.items[0]?.ticketKey).toBe(ticketKey)
    // Task 2 today (dueDate: today)
    expect(dashboard.tasksSource.data.today.total).toBe(1)
    expect(dashboard.tasksSource.data.today.items[0]?.title).toBe("T7 Second Task for Board")

    expect(dashboard.studioSource.hasAccess).toBe(true)
    expect(dashboard.studioSource.data).toBeDefined()
    expect(dashboard.studioSource.error).toBeUndefined()
    if (!dashboard.studioSource.hasAccess || !dashboard.studioSource.data) {
      throw new Error("Expected studioSource to have access and data")
    }

    expect(dashboard.studioSource.data.recentVideos.length).toBe(1)
    expect(dashboard.studioSource.data.recentVideos[0]?.title).toBe("T7 Studio Test Video")
    expect(dashboard.studioSource.data.activeJobs.length).toBe(1)
    expect(dashboard.studioSource.data.activeJobs[0]?.videoTitle).toBe("T7 Studio Test Video")
  })

  it("9. Thu hồi module (Module Revocation) bảo đảm an toàn dữ liệu", async () => {
    await prisma.userModule.deleteMany({
      where: { userId: userA.id, module: "tasks" },
    })

    // User A mất quyền tasks, vẫn còn youtube
    mocks.getSession.mockResolvedValue({ user: userA })

    const dashboard = await getTodayDashboardDataForUser("vi")
    expect(dashboard.tasksSource.hasAccess).toBe(false)
    expect(dashboard.tasksSource.data).toBeUndefined()
    expect(dashboard.studioSource.hasAccess).toBe(true)

    // Gọi action createTaskAction khi module revoked
    const deniedRes = await createTaskAction({ title: "Should Fail" })
    expect(deniedRes.ok).toBe(false)
    if (!deniedRes.ok) {
      expect(deniedRes.code).toBe("FORBIDDEN")
    }
  })

  it("10. R1 Cách ly owner Studio: job liên kết chéo video của user khác không làm lộ videoId hoặc videoTitle (User A và Admin)", async () => {
    // Tạo 1 video bí mật thuộc sở hữu của User B
    const privateVideoB = await prisma.studioVideo.create({
      data: {
        userId: userB.id,
        index: 99,
        name: "SUPER SECRET VIDEO OF B",
        pipeline: "ai_muse",
        idea: "Confidential research",
        style: "stealth",
        aspect: "16:9",
        language: "vi",
        status: "draft",
      },
    })

    // 1. User A có job vô tình/cố ý tham chiếu video của B
    const crossJobA = await prisma.studioJob.create({
      data: {
        userId: userA.id,
        videoId: privateVideoB.id,
        lane: "default",
        type: "script_generate",
        status: "running",
        payload: {},
      },
    })

    const summaryA = await getStudioTodaySummaryForOwner(userA.id, "vi")
    const leakedJobInA = summaryA.activeJobs.find((j) => j.id === crossJobA.id)
    expect(leakedJobInA).toBeDefined()
    // Phải redact cả videoTitle lẫn videoId về null
    expect(leakedJobInA?.videoTitle).toBeNull()
    expect(leakedJobInA?.videoId).toBeNull()

    // 2. Admin có job tham chiếu video của B
    const crossJobAdmin = await prisma.studioJob.create({
      data: {
        userId: adminUser.id,
        videoId: privateVideoB.id,
        lane: "default",
        type: "script_generate",
        status: "running",
        payload: {},
      },
    })

    const summaryAdmin = await getStudioTodaySummaryForOwner(adminUser.id, "vi")
    const leakedJobInAdmin = summaryAdmin.activeJobs.find((j) => j.id === crossJobAdmin.id)
    expect(leakedJobInAdmin).toBeDefined()
    // Kể cả admin khi dùng today adapter cho ownerId cũng KHÔNG được rò rỉ metadata video của B
    expect(leakedJobInAdmin?.videoTitle).toBeNull()
    expect(leakedJobInAdmin?.videoId).toBeNull()

    // Dọn dẹp các job và video chéo
    await prisma.studioJob.deleteMany({
      where: { id: { in: [crossJobA.id, crossJobAdmin.id] } },
    })
    await prisma.studioVideo.delete({
      where: { id: privateVideoB.id },
    })
  })
})
