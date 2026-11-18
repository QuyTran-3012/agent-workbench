import { beforeEach, describe, expect, it, vi } from "vitest"

const auth = vi.hoisted(() => vi.fn())
const verify = vi.hoisted(() => vi.fn())
vi.mock("@/modules/ai-office-clone/access", () => ({ requireAiOfficeCloneApiUser: auth, verifyTaskAccess: verify }))
vi.mock("@/server/db", () => ({ prisma: { aiOfficeCloneRelease: { findMany: vi.fn().mockResolvedValue([{ id: "r1" }]) } } }))
const svc = vi.hoisted(() => ({
  createReleaseService: vi.fn(),
  approveReleaseService: vi.fn(),
  approveProductionService: vi.fn(),
  rollbackReleaseService: vi.fn(),
}))
vi.mock("@/modules/ai-office-clone/deploy", async (orig) => ({ ...(await orig<object>()), ...svc }))
const pushSvc = vi.hoisted(() => ({ approvePushService: vi.fn() }))
vi.mock("@/modules/ai-office-clone/git-policy", async (orig) => ({ ...(await orig<object>()), ...pushSvc }))

import { NotPushedError, ReleaseDigestMismatchError } from "@/modules/ai-office-clone/deploy"
import { GET, POST } from "./route"
import { POST as approve } from "./[id]/approve/route"
import { POST as approveProd } from "./[id]/approve-production/route"
import { POST as rollback } from "./[id]/rollback/route"
import { POST as pushApprove } from "../tasks/[id]/push/approve/route"

const admin = { user: { id: "u1", role: "admin" } }
const member = { user: { id: "u2", role: "user" } }
const ctx = { params: Promise.resolve({ id: "x1" }) }
const req = (body: unknown) => new Request("http://t/x", { method: "POST", body: JSON.stringify(body) })

beforeEach(() => {
  vi.clearAllMocks()
  auth.mockResolvedValue(admin)
  verify.mockResolvedValue({ task: { id: "x1" } })
})

describe("release routes", () => {
  it("rejects non-admin everywhere and passes auth errors through", async () => {
    auth.mockResolvedValue(member)
    const calls = [GET(), POST(req({})), approve(req({}), ctx), approveProd(req({}), ctx), rollback(req({}), ctx), pushApprove(req({}), ctx)]
    for (const res of await Promise.all(calls)) expect(res.status).toBe(403)
    auth.mockResolvedValue({ error: Response.json({ ok: false }, { status: 401 }) })
    expect((await approve(req({}), ctx)).status).toBe(401)
    expect(svc.approveReleaseService).not.toHaveBeenCalled()
  })

  it("lists and creates releases", async () => {
    expect(await (await GET()).json()).toMatchObject({ ok: true, data: [{ id: "r1" }] })
    svc.createReleaseService.mockResolvedValue({ id: "r1" })
    const ok = await POST(req({ taskId: "t", target: "staging", idempotencyKey: "k" }))
    expect(ok.status).toBe(201)
    expect(svc.createReleaseService).toHaveBeenCalledWith({ taskId: "t", target: "staging", idempotencyKey: "k", actorId: "u1" })
    expect((await POST(req({ taskId: "t", target: "prod", idempotencyKey: "k" }))).status).toBe(400)
  })

  it("create returns 409 NOT_PUSHED when the task was never pushed", async () => {
    svc.createReleaseService.mockRejectedValue(new NotPushedError())
    const res = await POST(req({ taskId: "t", target: "staging", idempotencyKey: "k" }))
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ code: "NOT_PUSHED" })
  })

  it("approve routes return 409 on digest mismatch and 400 without digest", async () => {
    svc.approveReleaseService.mockRejectedValue(new ReleaseDigestMismatchError())
    const res = await approve(req({ digest: "d" }), ctx)
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ code: "ReleaseDigestMismatchError" })
    expect((await approveProd(req({}), ctx)).status).toBe(400)
    svc.approveProductionService.mockResolvedValue({ id: "a" })
    expect((await approveProd(req({ digest: "d" }), ctx)).status).toBe(200)
    expect(svc.approveProductionService).toHaveBeenCalledWith({ releaseId: "x1", digest: "d", actorId: "u1", channel: "web" })
  })

  it("rollback calls the service as the admin and hides unexpected errors", async () => {
    svc.rollbackReleaseService.mockResolvedValue({ state: "ROLLED_BACK", reportPath: null })
    expect((await rollback(req({}), ctx)).status).toBe(200)
    expect(svc.rollbackReleaseService).toHaveBeenCalledWith(expect.objectContaining({ releaseId: "x1", actorId: "u1" }))
    svc.rollbackReleaseService.mockRejectedValue(new Error("secret db detail"))
    const res = await rollback(req({}), ctx)
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain("secret")
  })

  it("push approval validates the sha and records it", async () => {
    expect((await pushApprove(req({ sha: "nope" }), ctx)).status).toBe(400)
    pushSvc.approvePushService.mockResolvedValue({ id: "a" })
    const sha = "c".repeat(40)
    expect((await pushApprove(req({ sha }), ctx)).status).toBe(201)
    expect(pushSvc.approvePushService).toHaveBeenCalledWith({ taskId: "x1", sha, actorId: "u1", channel: "web" })
    verify.mockResolvedValue({ error: Response.json({ ok: false }, { status: 404 }) })
    expect((await pushApprove(req({ sha }), ctx)).status).toBe(404)
  })
})
