import { describe, it, expect, vi, beforeEach } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import { FakeTelegramTransport } from "./transport"
import { handleIncomingMessage, type CommandContext } from "./commands"
import { assertCanPlan } from "../planning"
import { enqueuePlanningJob } from "../queue"

vi.mock("../planning", () => ({ assertCanPlan: vi.fn(), isPlanningRunning: vi.fn() }))
vi.mock("../queue", () => ({ enqueuePlanningJob: vi.fn(), getAiOfficeBoss: vi.fn(async () => ({})) }))

const REQ_A = "59085044-7542-4bdf-bc89-2436ec785125"
const REQ_B = "59085044-aaaa-4bdf-bc89-2436ec785125"

describe("Telegram intake commands", () => {
  let transport: FakeTelegramTransport
  let requests: Array<Record<string, unknown>>
  let ctx: CommandContext
  let findMany: ReturnType<typeof vi.fn>

  const send = (text: string, confirmed = false) =>
    handleIncomingMessage(ctx, {
      message_id: 1,
      chat: { id: 1, type: "private" },
      from: { id: 1 },
      date: 0,
      text,
    }, confirmed)

  beforeEach(() => {
    vi.mocked(assertCanPlan).mockReset().mockResolvedValue(undefined)
    vi.mocked(enqueuePlanningJob).mockReset().mockResolvedValue({ enqueued: true, jobId: "j1" } as never)
    transport = new FakeTelegramTransport()
    requests = [
      { id: REQ_A, title: "trang demo", state: "DRAFT", project: { key: "personal-workspace" }, _count: { plans: 0 } },
    ]
    findMany = vi.fn(async (args: { where?: { id: { startsWith: string } } }) => {
      const p = args.where?.id?.startsWith
      return p ? requests.filter((r) => (r.id as string).startsWith(p)) : requests
    })
    const db = { aiOfficeRequest: { findMany } } as unknown as PrismaClient
    ctx = { db, transport, allowlist: [1] }
  })

  it("/draft_list lists short id and queries only requests without a plan", async () => {
    await send("/draft_list")
    expect(transport.sentMessages[0].text).toContain("59085044")
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { plans: { none: { tasks: { some: {} } } } } }))
  })

  it("asks OK/Cancel before a dangerous command and does nothing else", async () => {
    await send("/rewrite_plan TASK-1")
    const m = transport.sentMessages[0]
    expect(m.text).toContain("Xác nhận")
    expect(m.reply_markup?.inline_keyboard[0].map((b) => b.callback_data)).toEqual(["do:rewrite_plan TASK-1", "no:x"])
    expect(enqueuePlanningJob).not.toHaveBeenCalled()
  })

  it("/retry asks OK/Cancel and refuses a task that is not FAILED", async () => {
    await send("/retry TASK-1")
    expect(transport.sentMessages[0].reply_markup?.inline_keyboard[0].map((b) => b.callback_data)).toEqual(["do:retry TASK-1", "no:x"])
    ctx = { ...ctx, db: { aiOfficeTask: { findFirst: vi.fn(async () => ({ id: "t1", key: "TASK-1", state: "RUNNING", version: 1 })) } } as unknown as PrismaClient }
    await send("/retry TASK-1", true)
    expect(transport.sentMessages[1].text).toContain("chỉ chạy lại được task FAILED")
  })

  it("/new with a project then plain text creates the request flow state", async () => {
    await send("/new proj")
    expect(transport.sentMessages[0].text).toContain("gửi tin nhắn tiếp theo")
  })

  it("/set_ui updates requiresUi only on DRAFT requests", async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }))
    ctx = { db: { aiOfficeRequest: { updateMany } } as unknown as PrismaClient, transport, allowlist: [1] }
    await send("/set_ui 59085044 on")
    expect(updateMany).toHaveBeenCalledWith({ where: { id: { startsWith: "59085044" }, state: "DRAFT" }, data: { requiresUi: true } })
    expect(transport.sentMessages[0].text).toContain("thiết kế giao diện")
    await send("/set_ui zz off")
    expect(transport.sentMessages[1].text).toContain("Cú pháp")
  })

  it("/draft_list reports an empty list", async () => {
    requests = []
    await send("/draft_list")
    expect(transport.sentMessages[0].text).toContain("Không có draft nào đang chờ")
  })

  it("/approve_draft_plan queues planning and replies at once", async () => {
    await send("/approve_draft_plan 59085044")

    expect(enqueuePlanningJob).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ requestId: REQ_A, rewrite: false, actorId: "telegram:1" })
    )
    expect(transport.sentMessages[0].text).toContain("Đang lập plan")
  })

  it("/approve_draft_plan refuses a request that already has a plan", async () => {
    requests[0]._count = { plans: 1 }
    await send("/approve_draft_plan 59085044")
    expect(enqueuePlanningJob).not.toHaveBeenCalled()
    expect(transport.sentMessages[0].text).toContain("đã có plan")
  })

  it("/approve_draft_plan rejects unknown and ambiguous ids", async () => {
    await send("/approve_draft_plan zzz")
    expect(transport.sentMessages[0].text).toContain("Không tìm thấy")

    requests.push({ id: REQ_B, title: "b", state: "DRAFT", project: { key: "p" }, _count: { plans: 0 } })
    await send("/approve_draft_plan 59085044")
    expect(transport.sentMessages[1].text).toContain("khớp nhiều")
    expect(enqueuePlanningJob).not.toHaveBeenCalled()
  })

  describe("/rewrite_plan", () => {
    const useTasks = (states: string[]) => {
      const db = {
        aiOfficeTask: {
          findFirst: vi.fn(async () => ({
            id: "t1",
            key: "TASK-1",
            planId: "p1",
            plan: { requestId: REQ_A },
            project: { key: "personal-workspace" },
          })),
          findMany: vi.fn(async () => states.map((state) => ({ state }))),
        },
      } as unknown as PrismaClient
      ctx = { db, transport, allowlist: [1] }
    }

    it("queues a rewrite for the plan's request", async () => {
      useTasks(["WAITING_APPROVAL", "WAITING_APPROVAL"])

      await send("/rewrite_plan TASK-1", true)

      expect(enqueuePlanningJob).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ requestId: REQ_A, rewrite: true }))
      expect(transport.sentMessages[0].text).toContain("Đang lập plan")
    })

    it("refuses once the plan is approved", async () => {
      useTasks(["WAITING_APPROVAL", "APPROVED"])
      await send("/rewrite_plan TASK-1", true)
      expect(enqueuePlanningJob).not.toHaveBeenCalled()
      expect(transport.sentMessages[0].text).toContain("không viết lại được")
    })
  })

  it("/approve_draft_plan reports why planning is refused", async () => {
    vi.mocked(assertCanPlan).mockRejectedValue(new Error("boom"))
    await send("/approve_draft_plan 59085044")
    expect(transport.sentMessages[0].text).toContain("boom")
    expect(enqueuePlanningJob).not.toHaveBeenCalled()
  })
})
