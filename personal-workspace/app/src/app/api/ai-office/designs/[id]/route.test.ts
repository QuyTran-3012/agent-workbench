import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import type { SessionUser } from "@/server/auth"

const findFirst = vi.hoisted(() => vi.fn())
vi.mock("@/server/db", () => ({ prisma: { aiOfficeApproval: { findFirst } } }))

import * as accessModule from "@/modules/ai-office/access"
import * as serviceModule from "@/modules/ai-office/service"
import { GET } from "./route"

const user = { id: "u1", name: "U", email: "u@e.test", role: "admin", banned: false, image: null } as SessionUser
const context = { params: Promise.resolve({ id: "plan-1" }) }
const req = () => new NextRequest("http://localhost/api/ai-office/designs/plan-1")

beforeEach(() => {
  vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({ user })
  vi.spyOn(accessModule, "verifyPlanAccess").mockResolvedValue({ plan: { id: "plan-1" } } as never)
})
afterEach(() => {
  vi.restoreAllMocks()
  findFirst.mockReset()
})

describe("GET /api/ai-office/designs/[id]", () => {
  it("returns the digest and approved=false when nothing is approved", async () => {
    vi.spyOn(serviceModule, "computePlanDesignDigest").mockResolvedValue("a".repeat(64))
    findFirst.mockResolvedValue(null)
    const res = await GET(req(), context)
    expect(await res.json()).toEqual({ ok: true, data: { digest: "a".repeat(64), approved: false } })
  })

  it("is approved only when the latest approval matches the current digest", async () => {
    vi.spyOn(serviceModule, "computePlanDesignDigest").mockResolvedValue("a".repeat(64))
    findFirst.mockResolvedValue({ action: "approve", digest: "A".repeat(64) })
    expect((await (await GET(req(), context)).json()).data.approved).toBe(true)
    findFirst.mockResolvedValue({ action: "approve", digest: "b".repeat(64) })
    expect((await (await GET(req(), context)).json()).data.approved).toBe(false)
    findFirst.mockResolvedValue({ action: "revoke", digest: "a".repeat(64) })
    expect((await (await GET(req(), context)).json()).data.approved).toBe(false)
  })

  it("returns a null digest when the plan has no design documents", async () => {
    vi.spyOn(serviceModule, "computePlanDesignDigest").mockResolvedValue(null)
    findFirst.mockResolvedValue(null)
    expect((await (await GET(req(), context)).json()).data).toEqual({ digest: null, approved: false })
  })
})
