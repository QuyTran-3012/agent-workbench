import { describe, it, expect, vi, beforeEach } from "vitest"
import type { PrismaClient } from "@/generated/prisma/client"
import { FakeTelegramTransport } from "./transport"
import { handleIncomingMessage, type CommandContext } from "./commands"
import { runPlanningPipeline } from "../planning"

vi.mock("../planning", () => ({ runPlanningPipeline: vi.fn() }))

const REQ_A = "59085044-7542-4bdf-bc89-2436ec785125"
const REQ_B = "59085044-aaaa-4bdf-bc89-2436ec785125"

describe("Telegram intake commands", () => {
  let transport: FakeTelegramTransport
  let requests: Array<Record<string, unknown>>
  let ctx: CommandContext

  const send = (text: string) =>
    handleIncomingMessage(ctx, {
      message_id: 1,
      chat: { id: 1, type: "private" },
      from: { id: 1 },
      date: 0,
      text,
    })

  beforeEach(() => {
    vi.mocked(runPlanningPipeline).mockReset()
    transport = new FakeTelegramTransport()
    requests = [
      { id: REQ_A, title: "trang demo", state: "DRAFT", project: { key: "personal-workspace" }, _count: { plans: 0 } },
    ]
    const db = {
      aiOfficeRequest: {
        findMany: async (args: { where?: { id: { startsWith: string } } }) => {
          const p = args.where?.id.startsWith
          return p ? requests.filter((r) => (r.id as string).startsWith(p)) : requests
        },
      },
    } as unknown as PrismaClient
    ctx = { db, transport, allowlist: [1] }
  })

  it("/intakes lists requests with short id and plan status", async () => {
    await send("/intakes")
    const text = transport.sentMessages[0].text
    expect(text).toContain("59085044")
    expect(text).toContain("chưa có plan")
  })

  it("/intakes reports an empty list", async () => {
    requests = []
    await send("/intakes")
    expect(transport.sentMessages[0].text).toContain("Chưa có yêu cầu intake")
  })

  it("/approve_intake runs the planning pipeline without the real CLI", async () => {
    vi.mocked(runPlanningPipeline).mockResolvedValue({
      planVersion: 1,
      createdTasks: [{ id: "t1", key: "TASK-1", title: "Core" }],
    } as never)

    await send("/approve_intake 59085044")

    expect(runPlanningPipeline).toHaveBeenCalledWith(
      REQ_A,
      expect.objectContaining({ actorId: "telegram:1", useRealCli: false })
    )
    expect(transport.sentMessages[0].text).toContain("TASK-1")
  })

  it("/approve_intake refuses a request that already has a plan", async () => {
    requests[0]._count = { plans: 1 }
    await send("/approve_intake 59085044")
    expect(runPlanningPipeline).not.toHaveBeenCalled()
    expect(transport.sentMessages[0].text).toContain("đã có plan")
  })

  it("/approve_intake rejects unknown and ambiguous ids", async () => {
    await send("/approve_intake zzz")
    expect(transport.sentMessages[0].text).toContain("Không tìm thấy")

    requests.push({ id: REQ_B, title: "b", state: "DRAFT", project: { key: "p" }, _count: { plans: 0 } })
    await send("/approve_intake 59085044")
    expect(transport.sentMessages[1].text).toContain("khớp nhiều")
    expect(runPlanningPipeline).not.toHaveBeenCalled()
  })

  it("/approve_intake reports pipeline errors", async () => {
    vi.mocked(runPlanningPipeline).mockRejectedValue(new Error("boom"))
    await send("/approve_intake 59085044")
    expect(transport.sentMessages[0].text).toContain("boom")
  })
})
