import { describe, it, expect, vi, beforeEach } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import { FakeTelegramTransport } from "./transport"
import {
  handleIncomingMessage,
  handleIncomingCallbackQuery,
  isUserAllowlisted,
  type CommandContext,
} from "./commands"
import { approvePlanService, startTaskService } from "../service"
import { parseAllowlist } from "./status"

vi.mock("../service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../service")>()
  return {
    ...actual,
    approvePlanService: vi.fn(actual.approvePlanService),
    startTaskService: vi.fn(actual.startTaskService),
  }
})

interface MockItem {
  id?: string
  [key: string]: unknown
}

describe("Telegram Commands & Allowlist", () => {
  let fakeTransport: FakeTelegramTransport
  let mockDb: PrismaClient
  let auditLogs: MockItem[]
  let projects: MockItem[]
  let plans: MockItem[]
  let tasks: MockItem[]
  let callbacks: Map<string, MockItem>
  let approvals: MockItem[]
  let events: MockItem[]

  beforeEach(() => {
    vi.mocked(approvePlanService).mockClear()
    vi.mocked(startTaskService).mockClear()
    fakeTransport = new FakeTelegramTransport()
    auditLogs = []
    projects = [
      {
        id: "proj-1",
        key: "ai-office",
        name: "AI Office Project",
        defaultBranch: "main",
        concurrencyLimit: 2,
        createdAt: new Date(),
      },
    ]
    plans = [
      {
        id: "plan-1",
        requestId: "req-1",
        planVersion: 1,
        status: "active",
        digest: "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
        request: { id: "req-1", projectId: "proj-1", title: "Test Feature Intake" },
        tasks: [{ id: "task-1", state: "WAITING_APPROVAL", version: 1 }],
        createdAt: new Date(),
      },
    ]
    tasks = [
      {
        id: "task-1",
        key: "TASK-1",
        title: "Build telegram bot adapter",
        projectId: "proj-1",
        planId: "plan-1",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "WAITING_APPROVAL",
        version: 1,
        plan: plans[0],
        project: projects[0],
        dependencies: [],
      },
    ]
    callbacks = new Map()
    approvals = []
    events = []

    const dbObj = {
      aiOfficeCloneProject: {
        findMany: vi.fn(async () => projects),
        findUnique: vi.fn(async ({ where }: { where: { key: string } }) => projects.find((p) => p.key === where.key) ?? null),
      },
      aiOfficeClonePlan: {
        findMany: vi.fn(async () => plans),
        findFirst: vi.fn(async () => plans[0]),
      },
      aiOfficeCloneTask: {
        findFirst: vi.fn(async ({ where }: { where: { OR?: Array<{ key?: string; id?: string }> } }) => {
          const keyOrId = where.OR?.[0]?.key
          return tasks.find((t) => t.key === keyOrId || t.id === keyOrId) ?? null
        }),
        findUniqueOrThrow: vi.fn(async () => tasks[0]),
        findMany: vi.fn(async () => tasks),
        update: vi.fn(async ({ data }: { data: unknown }) => ({ ...tasks[0], ...(data as object) })),
        updateMany: vi.fn(async () => ({ count: 1 })),
      },
      aiOfficeCloneTaskRun: {
        findFirst: vi.fn(async () => null),
      },
      aiOfficeCloneEvent: {
        findMany: vi.fn(async () => events),
        create: vi.fn(async ({ data }: { data: unknown }) => ({ id: 1, ...(data as object) })),
      },
      aiOfficeCloneApproval: {
        findFirst: vi.fn(async ({ where }: { where: { scope: string; targetId: string; action: string } }) => {
          return (
            approvals.find(
              (a) => a.scope === where.scope && a.targetId === where.targetId && a.action === where.action
            ) ?? null
          )
        }),
        create: vi.fn(async ({ data }: { data: unknown }) => {
          const record = { id: "appr-" + Math.random(), ...(data as object) }
          approvals.push(record)
          return record
        }),
      },
      aiOfficeCloneTelegramCallback: {
        create: vi.fn(async ({ data }: { data: { nonce: string; [key: string]: unknown } }) => {
          const record = { id: "cb-" + Math.random(), ...data, usedAt: null, createdAt: new Date() }
          callbacks.set(record.nonce, record)
          return record
        }),
        findUnique: vi.fn(async ({ where }: { where: { nonce: string } }) => callbacks.get(where.nonce) ?? null),
        update: vi.fn(
          async ({ where, data }: { where: { nonce: string; usedAt?: null; action?: string }; data: unknown }) => {
            const cur = callbacks.get(where.nonce)
            // Mirror Prisma P2025: the unique+filter where must match or nothing is updated.
            if (!cur || (where.usedAt === null && cur.usedAt !== null) || (where.action !== undefined && cur.action !== where.action)) {
              throw new Error("P2025 Record not found")
            }
            const updated = { ...cur, ...(data as object) }
            callbacks.set(where.nonce, updated)
            return updated
          }
        ),
      },
      aiOfficeCloneAuditLog: {
        create: vi.fn(async ({ data }: { data: unknown }) => {
          const log = { id: "log-" + Math.random(), ...(data as object), createdAt: new Date() }
          auditLogs.push(log)
          return log
        }),
      },
      $executeRaw: vi.fn(async () => 1),
      $queryRaw: vi.fn(async () => []),
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(dbObj)),
    }

    mockDb = dbObj as unknown as PrismaClient
  })

  it("checks allowlist by numeric user id only", () => {
    const allowlist = [123456]

    expect(isUserAllowlisted({ id: 123456 }, allowlist)).toBe(true)
    expect(isUserAllowlisted({ id: 555555, username: "stranger" }, allowlist)).toBe(false)
    expect(isUserAllowlisted({ id: 555555 }, [])).toBe(false)
  })

  it("grants nothing to a username, even if listed", () => {
    expect(isUserAllowlisted({ id: 7, username: "owner" }, parseAllowlist("@owner,owner"))).toBe(false)
    expect(isUserAllowlisted({ id: 7 }, parseAllowlist("7, abc ,-3"))).toBe(true)
  })

  it("does not call approve or start services on action mismatch", async () => {
    const ctx: CommandContext = { db: mockDb, transport: fakeTransport, allowlist: [123456] }
    callbacks.set("nonce-approve-0000000000000000000", {
      id: "cb-x",
      nonce: "nonce-approve-0000000000000000000",
      chatUserId: "123456",
      action: "approve",
      targetId: "task-1",
      payload: { planId: "plan-1", planVersion: 1, digest: "d", taskId: "task-1" },
      expiresAt: new Date(Date.now() + 600000),
      usedAt: null,
      createdAt: new Date(),
    })

    await handleIncomingCallbackQuery(ctx, {
      id: "q-x",
      from: { id: 123456 },
      data: "start:nonce-approve-0000000000000000000",
    })

    expect(callbacks.get("nonce-approve-0000000000000000000")?.usedAt).toBeNull()
    expect(approvePlanService).not.toHaveBeenCalled()
    expect(startTaskService).not.toHaveBeenCalled()
    expect(fakeTransport.answeredCallbacks[0].show_alert).toBe(true)
  })

  describe("callback replay and cancel", () => {
    const NONCE = "nonce-cancel-00000000000000000000"
    const seed = (usedAt: Date | null = null) =>
      callbacks.set(NONCE, {
        id: "cb-c",
        nonce: NONCE,
        chatUserId: "123456",
        action: "approve",
        targetId: "task-1",
        payload: { planId: "plan-1", planVersion: 1, digest: "d", taskId: "task-1" },
        expiresAt: new Date(Date.now() + 600000),
        usedAt,
        createdAt: new Date(),
      })
    const ctx = (): CommandContext => ({ db: mockDb, transport: fakeTransport, allowlist: [123456, 654321] })

    it("rejects replay of an already used nonce", async () => {
      const usedAt = new Date()
      seed(usedAt)
      await handleIncomingCallbackQuery(ctx(), { id: "q1", from: { id: 123456 }, data: `approve:${NONCE}` })
      expect(approvePlanService).not.toHaveBeenCalled()
      expect(callbacks.get(NONCE)?.usedAt).toBe(usedAt)
      expect(fakeTransport.answeredCallbacks[0].show_alert).toBe(true)
    })

    it("rejects a forged cancel from a different user without burning the nonce", async () => {
      seed()
      await handleIncomingCallbackQuery(ctx(), { id: "q2", from: { id: 654321 }, data: `cancel:${NONCE}` })
      expect(callbacks.get(NONCE)?.usedAt).toBeNull()
      expect(fakeTransport.answeredCallbacks[0].show_alert).toBe(true)
    })

    it("burns the nonce on a legitimate cancel and calls no approve/start service", async () => {
      seed()
      await handleIncomingCallbackQuery(ctx(), { id: "q3", from: { id: 123456 }, data: `cancel:${NONCE}` })
      expect(callbacks.get(NONCE)?.usedAt).toBeInstanceOf(Date)
      expect(approvePlanService).not.toHaveBeenCalled()
      expect(startTaskService).not.toHaveBeenCalled()
      expect(fakeTransport.answeredCallbacks[0].text).toContain("Đã hủy")
    })
  })

  it("blocks unauthorized users, records audit log, and does not execute command", async () => {
    const ctx: CommandContext = {
      db: mockDb,
      transport: fakeTransport,
      allowlist: [123456],
    }

    await handleIncomingMessage(ctx, {
      message_id: 1,
      chat: { id: 9999, type: "private" },
      from: { id: 9999, username: "unauthorized_user" },
      date: Math.floor(Date.now() / 1000),
      text: "/projects",
    })

    expect(fakeTransport.sentMessages).toHaveLength(1)
    expect(fakeTransport.sentMessages[0].text).toContain("Truy cập bị từ chối")
    expect(auditLogs).toHaveLength(1)
    expect(auditLogs[0].action).toBe("telegram.unauthorized_access")
    expect(auditLogs[0].actor).toBe("telegram:9999")
  })

  it("handles /projects command for authorized user", async () => {
    const ctx: CommandContext = {
      db: mockDb,
      transport: fakeTransport,
      allowlist: [123456],
    }

    await handleIncomingMessage(ctx, {
      message_id: 1,
      chat: { id: 123456, type: "private" },
      from: { id: 123456, username: "owner" },
      date: Math.floor(Date.now() / 1000),
      text: "/projects",
    })

    expect(fakeTransport.sentMessages).toHaveLength(1)
    expect(fakeTransport.sentMessages[0].text).toContain("ai-office")
    expect(fakeTransport.sentMessages[0].text).toContain("AI Office Project")
  })

  it("handles /plan command to inspect task and plan details", async () => {
    const ctx: CommandContext = {
      db: mockDb,
      transport: fakeTransport,
      allowlist: [123456],
    }

    await handleIncomingMessage(ctx, {
      message_id: 1,
      chat: { id: 123456, type: "private" },
      from: { id: 123456 },
      date: Math.floor(Date.now() / 1000),
      text: "/plan TASK-1",
    })

    expect(fakeTransport.sentMessages).toHaveLength(1)
    expect(fakeTransport.sentMessages[0].text).toContain("TASK-1")
    expect(fakeTransport.sentMessages[0].text).toContain("WAITING_APPROVAL")
    expect(fakeTransport.sentMessages[0].text).toContain("Plan Version: `v1`")
  })

  it("handles /approve by issuing confirmation button with single-use nonce", async () => {
    const ctx: CommandContext = {
      db: mockDb,
      transport: fakeTransport,
      allowlist: [123456],
    }

    await handleIncomingMessage(ctx, {
      message_id: 1,
      chat: { id: 123456, type: "private" },
      from: { id: 123456 },
      date: Math.floor(Date.now() / 1000),
      text: "/approve TASK-1",
    })

    expect(fakeTransport.sentMessages).toHaveLength(1)
    const msg = fakeTransport.sentMessages[0]
    expect(msg.text).toContain("Xác nhận Duyệt Plan")
    expect(msg.reply_markup?.inline_keyboard).toBeDefined()

    const confirmBtn = msg.reply_markup?.inline_keyboard[0][0]
    expect(confirmBtn?.text).toContain("Xác nhận Duyệt")
    expect(confirmBtn?.callback_data).toMatch(/^approve:[a-f0-9]{32}$/)

    // Verify callback was created in mock DB with 10 min TTL
    expect(callbacks.size).toBe(1)
    const nonce = confirmBtn!.callback_data!.split(":")[1]
    const cbRecord = callbacks.get(nonce)
    expect(cbRecord).toBeDefined()
    expect(cbRecord?.action).toBe("approve")
    expect(cbRecord?.targetId).toBe("task-1")
  })

  it("handles /start by issuing confirmation button for APPROVED task", async () => {
    tasks[0].state = "APPROVED"

    const ctx: CommandContext = {
      db: mockDb,
      transport: fakeTransport,
      allowlist: [123456],
    }

    await handleIncomingMessage(ctx, {
      message_id: 1,
      chat: { id: 123456, type: "private" },
      from: { id: 123456 },
      date: Math.floor(Date.now() / 1000),
      text: "/start TASK-1",
    })

    expect(fakeTransport.sentMessages).toHaveLength(1)
    const msg = fakeTransport.sentMessages[0]
    expect(msg.text).toContain("Xác nhận Khởi chạy Task")
    const confirmBtn = msg.reply_markup?.inline_keyboard[0][0]
    expect(confirmBtn?.callback_data).toMatch(/^start:[a-f0-9]{32}$/)
  })

  it("processes callback query for approve and marks callback consumed", async () => {
    const ctx: CommandContext = {
      db: mockDb,
      transport: fakeTransport,
      allowlist: [123456],
    }

    callbacks.set("validnonce1234567890abcdef123456", {
      id: "cb-1",
      nonce: "validnonce1234567890abcdef123456",
      chatUserId: "123456",
      action: "approve",
      targetId: "task-1",
      payload: {
        planId: "plan-1",
        planVersion: 1,
        digest: "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
        taskId: "task-1",
      },
      expiresAt: new Date(Date.now() + 600000),
      usedAt: null,
      createdAt: new Date(),
    })

    await handleIncomingCallbackQuery(ctx, {
      id: "q-1",
      from: { id: 123456 },
      data: "approve:validnonce1234567890abcdef123456",
      message: {
        message_id: 1,
        chat: { id: 123456, type: "private" },
        date: Math.floor(Date.now() / 1000),
      },
    })

    expect(fakeTransport.answeredCallbacks).toHaveLength(1)
    expect(fakeTransport.answeredCallbacks[0].text).toContain("Đã duyệt thành công")
  })

  it("rejects /deploy to production without explicit production approval", async () => {
    tasks[0].state = "COMPLETED"

    const ctx: CommandContext = {
      db: mockDb,
      transport: fakeTransport,
      allowlist: [123456],
    }

    await handleIncomingMessage(ctx, {
      message_id: 1,
      chat: { id: 123456, type: "private" },
      from: { id: 123456 },
      date: Math.floor(Date.now() / 1000),
      text: "/deploy TASK-1 production",
    })

    expect(fakeTransport.sentMessages).toHaveLength(1)
    expect(fakeTransport.sentMessages[0].text).toContain("chưa có phê duyệt production độc lập")

    // Audit log should record rejection
    expect(auditLogs.some((l) => l.action === "telegram.deploy.rejected")).toBe(true)
  })

  it("sanitizes and truncates logs in /logs command", async () => {
    events = [
      {
        id: "1",
        taskId: "task-1",
        type: "agent.started",
        payload: {
          token: "123456789:ABCdefGHIjklMNOpqrSTUvwxYZ123456789",
          key: "sk-abcdefghijklmnopqrstuvwxyz123456",
          msg: "A".repeat(2000),
        },
      },
    ]

    const ctx: CommandContext = {
      db: mockDb,
      transport: fakeTransport,
      allowlist: [123456],
    }

    await handleIncomingMessage(ctx, {
      message_id: 1,
      chat: { id: 123456, type: "private" },
      from: { id: 123456 },
      date: Math.floor(Date.now() / 1000),
      text: "/logs TASK-1",
    })

    expect(fakeTransport.sentMessages).toHaveLength(1)
    const logText = fakeTransport.sentMessages[0].text
    expect(logText).not.toContain("123456789:ABCdefGHIjklMNOpqrSTUvwxYZ123456789")
    expect(logText).not.toContain("sk-abcdefghijklmnopqrstuvwxyz123456")
    expect(logText).toContain("[REDACTED_TELEGRAM_TOKEN]")
    expect(logText).toContain("[REDACTED_OPENAI_KEY]")
    expect(logText).toContain("... [truncated for Telegram")
  })
})
