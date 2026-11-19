import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { FixCyclesExhaustedError } from "@/modules/ai-office/verification"

vi.mock("@/modules/ai-office/access", () => ({
  requireAiOfficeApiUser: vi.fn().mockResolvedValue({ user: { id: "user-1" } }),
  verifyTaskRunAccess: vi.fn().mockResolvedValue({ task: { id: "t1", version: 3 }, project: { id: "p1" } }),
}))
vi.mock("@/modules/ai-office/service", () => ({ retryTaskService: vi.fn() }))
vi.mock("@/modules/ai-office/queue", () => ({
  buildAiOfficeJobPayload: vi.fn(),
  enqueueAiOfficeJob: vi.fn(),
  getAiOfficeBoss: vi.fn(),
}))

import { retryTaskService } from "@/modules/ai-office/service"
import { POST } from "./route"

const call = () =>
  POST(
    new NextRequest("http://localhost/api/ai-office/task-runs/r1/retry", {
      method: "POST",
      body: JSON.stringify({ idempotencyKey: "k1" }),
    }),
    { params: Promise.resolve({ id: "r1" }) }
  )

describe("POST task-runs/[id]/retry", () => {
  beforeEach(() => vi.clearAllMocks())

  it("retry returns 409 when fix cycles are exhausted", async () => {
    vi.mocked(retryTaskService).mockRejectedValue(new FixCyclesExhaustedError(3))
    const res = await call()
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ ok: false, code: "FIX_CYCLES_EXHAUSTED" })
  })
})
