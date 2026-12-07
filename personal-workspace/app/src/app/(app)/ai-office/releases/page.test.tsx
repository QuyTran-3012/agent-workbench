import { beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  getLocale: vi.fn(),
  requireUser: vi.fn(),
  projectFindMany: vi.fn(),
  releaseFindMany: vi.fn(),
  eventFindMany: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
}))

vi.mock("@/lib/get-locale", () => ({
  getLocale: mocks.getLocale,
}))

vi.mock("@/server/session", () => ({
  requireUser: mocks.requireUser,
}))

vi.mock("@/server/db", () => ({
  prisma: {
    aiOfficeProject: { findMany: mocks.projectFindMany },
    aiOfficeRelease: { findMany: mocks.releaseFindMany },
    aiOfficeEvent: { findMany: mocks.eventFindMany },
  },
}))

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}))

import AiOfficeReleasesPage from "./page"

describe("AiOfficeReleasesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getLocale.mockResolvedValue("vi")
    mocks.requireUser.mockResolvedValue({ id: "u-admin", role: "admin" })
    mocks.projectFindMany.mockResolvedValue([
      { id: "proj-1", key: "mekong", name: "Mekong Contractors" },
    ])
    mocks.releaseFindMany.mockResolvedValue([])
    mocks.eventFindMany.mockResolvedValue([])
  })

  test("rejects non-admin users with notFound", async () => {
    mocks.requireUser.mockResolvedValue({ id: "u-user", role: "user" })
    await expect(AiOfficeReleasesPage()).rejects.toThrow("NEXT_NOT_FOUND")
  })

  test("renders deploy history rows from faked events and keeps manual releases collapsed when empty", async () => {
    mocks.eventFindMany.mockResolvedValue([
      {
        id: BigInt(6),
        projectId: "proj-1",
        taskId: "task-2",
        runId: null,
        type: "task.deployment_failed",
        payload: { reason: "compose build failed" },
        createdAt: new Date("2026-11-29T10:10:00.000Z"),
        project: { key: "mekong" },
        task: { key: "TASK-303", title: "Fix migration" },
      },
      {
        id: BigInt(5),
        projectId: "proj-1",
        taskId: "task-2",
        runId: null,
        type: "task.integrated",
        payload: { branch: "mekong-contractors", sha: "222233334444", merged: true, pushed: true },
        createdAt: new Date("2026-11-29T10:09:00.000Z"),
        project: { key: "mekong" },
        task: { key: "TASK-303", title: "Fix migration" },
      },
      {
        id: BigInt(2),
        projectId: "proj-1",
        taskId: "task-1",
        runId: null,
        type: "task.deployed",
        payload: { sha: "1111aaaa2222", projectName: "mekong-app", port: 3020 },
        createdAt: new Date("2026-11-29T10:01:00.000Z"),
        project: { key: "mekong" },
        task: { key: "TASK-302", title: "Deploy history" },
      },
      {
        id: BigInt(1),
        projectId: "proj-1",
        taskId: "task-1",
        runId: null,
        type: "task.integrated",
        payload: { branch: "mekong-contractors", sha: "1111aaaa2222", merged: true, pushed: true },
        createdAt: new Date("2026-11-29T10:00:00.000Z"),
        project: { key: "mekong" },
        task: { key: "TASK-302", title: "Deploy history" },
      },
    ])

    const html = renderToString(await AiOfficeReleasesPage()).replace(/<!-- -->/g, "")

    expect(html).toContain("Lịch sử deploy")
    expect(html).toContain("TASK-302 · Deploy history")
    expect(html).toContain("TASK-303 · Fix migration")
    expect(html).toContain(":3020")
    expect(html).toContain("Đã deploy")
    expect(html).toContain("Phát hành thủ công")
    // Collapsed when there are no manual releases
    expect(html).toMatch(/data-testid="manual-releases-section"[^>]*>/)
    expect(html).not.toMatch(/<details[^>]*\bopen(?:=| |>)[^>]*data-testid="manual-releases-section"/)
    expect(html).not.toMatch(/data-testid="manual-releases-section"[^>]*\bopen(?:=| |>)/)
  })

  test("renders empty state when there are no deploy events", async () => {
    const html = renderToString(await AiOfficeReleasesPage()).replace(/<!-- -->/g, "")

    expect(html).toContain('data-testid="deploy-history-empty"')
    expect(html).toContain("Chưa có lần deploy nào")
    expect(html).toContain("nhánh chung và cấu hình deploy")
  })

  test("applies project and status searchParams and opens manual releases when releases exist", async () => {
    mocks.releaseFindMany.mockResolvedValue([
      {
        id: "rel-1",
        taskId: "task-1",
        sha: "abcdef1234567890",
        target: "staging",
        state: "WAITING_DEPLOY_APPROVAL",
        configDigest: "digest",
        task: { project: { deployConfig: null } },
      },
    ])
    mocks.eventFindMany.mockResolvedValue([
      {
        id: BigInt(4),
        projectId: "proj-1",
        taskId: "task-2",
        runId: null,
        type: "task.deployment_failed",
        payload: { reason: "timeout" },
        createdAt: new Date("2026-11-29T10:05:00.000Z"),
        project: { key: "mekong" },
        task: { key: "TASK-303", title: "Failed row" },
      },
      {
        id: BigInt(3),
        projectId: "proj-1",
        taskId: "task-2",
        runId: null,
        type: "task.integrated",
        payload: { branch: "shared", sha: "bbbb1111", merged: true, pushed: true },
        createdAt: new Date("2026-11-29T10:04:00.000Z"),
        project: { key: "mekong" },
        task: { key: "TASK-303", title: "Failed row" },
      },
      {
        id: BigInt(2),
        projectId: "proj-1",
        taskId: "task-1",
        runId: null,
        type: "task.deployed",
        payload: { sha: "aaaa1111", projectName: "app", port: 3000 },
        createdAt: new Date("2026-11-29T10:01:00.000Z"),
        project: { key: "mekong" },
        task: { key: "TASK-302", title: "Passed row" },
      },
      {
        id: BigInt(1),
        projectId: "proj-1",
        taskId: "task-1",
        runId: null,
        type: "task.integrated",
        payload: { branch: "shared", sha: "aaaa1111", merged: true, pushed: true },
        createdAt: new Date("2026-11-29T10:00:00.000Z"),
        project: { key: "mekong" },
        task: { key: "TASK-302", title: "Passed row" },
      },
    ])

    const html = renderToString(
      await AiOfficeReleasesPage({
        searchParams: Promise.resolve({ project: "mekong", status: "failed" }),
      })
    ).replace(/<!-- -->/g, "")

    expect(mocks.eventFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ projectId: "proj-1" }),
      })
    )
    expect(html).toContain("TASK-303 · Failed row")
    expect(html).not.toContain("TASK-302 · Passed row")
    // Summary still reflects project totals (1 deployed, 1 failed, 2 total)
    expect(html).toContain('data-testid="deploy-history-summary"')
    // Manual releases section is open when releases exist
    expect(html).toMatch(/<details[^>]*open[^>]*data-testid="manual-releases-section"/)
  })

  test("renders English labels without Vietnamese diacritics when locale is en", async () => {
    mocks.getLocale.mockResolvedValue("en")
    const html = renderToString(await AiOfficeReleasesPage()).replace(/<!-- -->/g, "")

    expect(html).toContain("Deploy history")
    expect(html).toContain("No deploys yet")
    expect(html).toContain("Manual releases")
    expect(html).not.toMatch(
      /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/
    )
  })
})
