import { beforeEach, describe, expect, test, vi } from "vitest"

const db = vi.hoisted(() => ({
  findMany: vi.fn(),
  upsert: vi.fn(),
  deleteMany: vi.fn(),
}))
vi.mock("@/server/db", () => ({ prisma: { userModule: db } }))

import { getEnabledModules, setModule } from "@/modules/access/user-modules"

describe("module persistence boundary", () => {
  beforeEach(() => vi.clearAllMocks())

  test.each([
    "",
    "settings",
    "admin",
    "user-management",
    "knowledge-graph",
    "operations",
    "roadmap",
    "unknown",
  ])("rejects %s without writing", async (slug) => {
    await expect(setModule("u1", slug, true)).rejects.toThrow("INVALID_MODULE")
    expect(db.upsert).not.toHaveBeenCalled()
    expect(db.deleteMany).not.toHaveBeenCalled()
  })

  test("enabling twice uses the composite key to avoid duplicates", async () => {
    await setModule("u1", "youtube", true)
    expect(db.upsert).toHaveBeenCalledWith({
      where: { userId_module: { userId: "u1", module: "youtube" } },
      create: { userId: "u1", module: "youtube" },
      update: {},
    })
  })

  test("can enable and disable the tasks module", async () => {
    await setModule("u1", "tasks", true)
    expect(db.upsert).toHaveBeenCalledWith({
      where: { userId_module: { userId: "u1", module: "tasks" } },
      create: { userId: "u1", module: "tasks" },
      update: {},
    })

    await setModule("u1", "tasks", false)
    expect(db.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1", module: "tasks" },
    })
  })

  test("disabling is idempotent and scoped to one user", async () => {
    await setModule("u1", "youtube", false)
    expect(db.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1", module: "youtube" },
    })
  })

  test("unknown stored permissions cannot grant access", async () => {
    db.findMany.mockResolvedValue([
      { module: "youtube" },
      { module: "tasks" },
      { module: "user-management" },
    ])
    expect(await getEnabledModules("u1")).toEqual(["youtube", "tasks"])
    expect(db.findMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
      select: { module: true },
    })
  })
})
