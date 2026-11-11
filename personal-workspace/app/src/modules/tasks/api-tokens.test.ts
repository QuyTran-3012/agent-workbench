import { randomBytes, randomUUID } from "node:crypto"
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest"
import type { SessionUser } from "@/server/auth"

const state = vi.hoisted(() => ({
  user: null as SessionUser | null,
  headers: new Headers(),
}))
vi.mock("@/server/session", () => ({ getSessionUser: async () => state.user }))
vi.mock("next/headers", () => ({ headers: async () => state.headers }))

import { prisma } from "@/server/db"
import {
  authenticateTaskToken,
  issueApiToken,
  listApiTokens,
  revokeApiToken,
} from "./api-tokens"
import { getTasksUser } from "./access"
import { createTask, getTaskById, updateTask } from "./repository"
import {
  addTaskCommentForUser,
  claimTaskForUser,
  createTaskForUser,
  getTaskByIdForUser,
  listTasksForUser,
  updateTaskForUser,
} from "./service"

const prefix = "task-token-test-"
describe.skipIf(!process.env.DATABASE_URL_TEST)("Tasks token security", () => {
  beforeAll(() => {
    if (
      new URL(process.env.DATABASE_URL!).pathname !== "/personal_workspace_test"
    )
      throw new Error("TEST_DATABASE_REQUIRED")
  })
  afterEach(async () => {
    state.user = null
    state.headers = new Headers()
    await prisma.user.deleteMany({ where: { email: { startsWith: prefix } } })
  })
  afterAll(async () => {
    await prisma.$disconnect()
  })

  async function owner() {
    const user = await prisma.user.create({
      data: {
        id: randomUUID(),
        email: `${prefix}${randomUUID()}@example.test`,
        name: "Token QA",
        modules: { create: { module: "tasks" } },
      },
    })
    state.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: "user",
      banned: false,
      image: null,
    }
    return user
  }
  async function token(
    role: "planner" | "executor",
    agent: string | null = null
  ) {
    const result = await issueApiToken({ name: "QA", role, agent, days: 7 })
    if (!result.ok) throw new Error("TOKEN_ISSUE_FAILED")
    return result
  }
  function bearer(secret: string) {
    state.user = null
    state.headers = new Headers({ authorization: `Bearer ${secret}` })
  }

  it("limits active tokens atomically and keeps active tokens visible", async () => {
    const user = await owner()
    await prisma.taskApiToken.createMany({
      data: Array.from({ length: 19 }, () => ({
        id: randomUUID(),
        ownerId: user.id,
        name: "Existing",
        role: "planner",
        prefix: "fixture",
        tokenHash: randomBytes(32).toString("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      })),
    })
    const results = await Promise.all([
      issueApiToken({ name: "Concurrent A", role: "planner", days: 7 }),
      issueApiToken({ name: "Concurrent B", role: "planner", days: 7 }),
    ])
    expect(results.filter((row) => row.ok)).toHaveLength(1)
    expect(
      results.filter((row) => !row.ok && row.code === "TOKEN_LIMIT")
    ).toHaveLength(1)
    expect(await listApiTokens()).toHaveLength(20)
  })

  it("shows raw token once, stores only a hash, and rejects expiry/revocation", async () => {
    await owner()
    const issued = await token("planner")
    const row = await prisma.taskApiToken.findUniqueOrThrow({
      where: { id: issued.id },
    })
    expect(row.tokenHash).toHaveLength(64)
    expect(JSON.stringify(row)).not.toContain(issued.token)
    const list = await listApiTokens()
    expect(JSON.stringify(list)).not.toContain(issued.token)
    expect(JSON.stringify(list)).not.toContain(row.tokenHash)
    expect(await authenticateTaskToken(`Bearer ${issued.token}`)).toMatchObject(
      { taskToken: { role: "planner" } }
    )
    expect(await revokeApiToken(issued.id)).toEqual({ ok: true })
    expect(await authenticateTaskToken(`Bearer ${issued.token}`)).toBeNull()
    const expired = await token("planner")
    await prisma.taskApiToken.update({
      where: { id: expired.id },
      data: {
        createdAt: new Date(Date.now() - 172800000),
        expiresAt: new Date(Date.now() - 86400000),
      },
    })
    expect(await authenticateTaskToken(`Bearer ${expired.token}`)).toBeNull()
  })

  it("requires browser session for issuing/revoking and never falls back from an invalid bearer", async () => {
    await owner()
    state.headers = new Headers({ authorization: "Bearer invalid" })
    expect(await getTasksUser()).toBeNull()
    state.headers = new Headers()
    const issued = await token("planner")
    bearer(issued.token)
    expect(
      await issueApiToken({ name: "no", role: "planner", days: 7 })
    ).toMatchObject({ ok: false, code: "FORBIDDEN" })
    expect(await revokeApiToken(issued.id)).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    })
  })

  it("planner may create own tasks, but never sees another owner's tasks", async () => {
    const first = await owner()
    const issued = await token("planner")
    const second = await owner()
    const foreign = await createTask(prisma, second.id, { title: "Foreign" })
    if (!foreign.ok) throw new Error("FIXTURE_FAILED")
    bearer(issued.token)
    const made = await createTaskForUser({
      title: "Owned",
      assignedAgent: "codex",
      description: "Execute only the brief",
    })
    expect(made).toMatchObject({ ok: true, data: { ownerId: first.id } })
    expect(await getTaskByIdForUser(foreign.data.id)).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    })
  })

  it("executor is bound to its agent, cannot create/reassign/edit prompts/mark done, and can submit review", async () => {
    const user = await owner()
    const issued = await token("executor", "codex")
    const task = await createTask(prisma, user.id, {
      title: "Run",
      description: "Follow the brief",
      assignedAgent: "codex",
    })
    const other = await createTask(prisma, user.id, {
      title: "Other agent",
      assignedAgent: "claude",
    })
    if (!task.ok || !other.ok) throw new Error("FIXTURE_FAILED")
    bearer(issued.token)
    expect(await createTaskForUser({ title: "Denied" })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    })
    expect(await getTaskByIdForUser(other.data.id)).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    })
    const list = await listTasksForUser()
    if (!list.ok) throw new Error("LIST_FAILED")
    expect(list.data.items.map((row) => row.id)).toEqual([task.data.id])
    expect(await listTasksForUser({ assignedAgent: "claude" })).toMatchObject({
      ok: false,
      code: "FORBIDDEN",
    })
    expect(
      await claimTaskForUser(task.data.id, {
        agent: "claude",
        expectedVersion: 1,
      })
    ).toMatchObject({ ok: false, code: "FORBIDDEN" })
    expect(
      await claimTaskForUser(task.data.id, {
        agent: "codex",
        expectedVersion: 1,
      })
    ).toMatchObject({ ok: true })
    for (const mutation of [
      { status: "done" },
      { description: "Overwritten" },
      { assignedAgent: "claude" },
      { status: "in_review", title: "Overwritten" },
    ]) {
      expect(
        await updateTaskForUser(task.data.id, {
          expectedVersion: 2,
          ...mutation,
        })
      ).toMatchObject({ ok: false, code: "FORBIDDEN" })
    }
    const report = await addTaskCommentForUser(task.data.id, {
      expectedVersion: 2,
      body: "Implemented; gates passed",
    })
    if (!report.ok) throw new Error("REPORT_FAILED")
    expect(
      await updateTaskForUser(task.data.id, {
        expectedVersion: report.data.version,
        status: "in_review",
      })
    ).toMatchObject({
      ok: true,
      data: { status: "in_review", description: "Follow the brief" },
    })
  })

  it("reassignment is checked under lock before executor reports or updates", async () => {
    const user = await owner()
    const issued = await token("executor", "codex")
    const task = await createTask(prisma, user.id, {
      title: "Run",
      description: "Prompt",
      assignedAgent: "codex",
      status: "in_progress",
    })
    if (!task.ok) throw new Error("FIXTURE_FAILED")
    await updateTask(prisma, user.id, task.data.id, {
      expectedVersion: 1,
      assignedAgent: "claude",
    })
    bearer(issued.token)
    expect(
      await addTaskCommentForUser(task.data.id, {
        expectedVersion: 2,
        body: "Cannot write",
      })
    ).toMatchObject({ ok: false, code: "NOT_FOUND" })
    expect(
      await updateTaskForUser(task.data.id, {
        expectedVersion: 2,
        status: "in_review",
      })
    ).toMatchObject({ ok: false, code: "NOT_FOUND" })
    expect(
      (await getTaskById(prisma, user.id, task.data.id))?.comments
    ).toEqual([])
  })

  it("disabled module, banned owner and foreign revocation deny access immediately", async () => {
    const first = await owner()
    const issued = await token("planner")
    await owner()
    expect(await revokeApiToken(issued.id)).toMatchObject({
      ok: false,
      code: "NOT_FOUND",
    })
    await prisma.user.update({
      where: { id: first.id },
      data: { banned: true },
    })
    expect(await authenticateTaskToken(`Bearer ${issued.token}`)).toBeNull()
    await prisma.user.update({
      where: { id: first.id },
      data: { banned: false },
    })
    await prisma.userModule.deleteMany({ where: { userId: first.id } })
    expect(await authenticateTaskToken(`Bearer ${issued.token}`)).toBeNull()
  })
})
