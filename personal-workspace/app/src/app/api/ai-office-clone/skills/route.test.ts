import { beforeEach, describe, expect, it, vi } from "vitest"

const auth = vi.hoisted(() => vi.fn())
vi.mock("@/modules/ai-office-clone/access", () => ({ requireAiOfficeCloneApiUser: auth }))
const findMany = vi.hoisted(() => vi.fn())
vi.mock("@/server/db", () => ({
  prisma: { aiOfficeCloneSkillRegistry: { findMany } },
}))
const rescan = vi.hoisted(() => vi.fn().mockResolvedValue({ upserted: 2, issues: [] }))
vi.mock("@/modules/ai-office-clone/skills", () => ({ rescanSkillRegistry: rescan, resolveConfigPath: () => "/x/rules/global.md" }))
vi.mock("@/modules/ai-office-clone/policy", () => ({ listRuleFiles: vi.fn().mockResolvedValue([{ file: "global.md" }]) }))

import { GET as listRules } from "../rules/route"
import { POST } from "./rescan/route"
import { GET } from "./route"

const admin = { user: { id: "u1", role: "admin" } }
const member = { user: { id: "u2", role: "user" } }
beforeEach(() => {
  auth.mockResolvedValue(admin)
  findMany.mockResolvedValue([{ skillId: "a" }])
})

describe("skills routes", () => {
  it("lists skills for admin", async () => {
    const res = await GET()
    expect(await res.json()).toMatchObject({ ok: true, data: [{ skillId: "a" }] })
  })
  it("returns a coded 500 when the registry table is unavailable", async () => {
    findMany.mockRejectedValue(new Error("relation does not exist"))
    const res = await GET()
    expect(res.status).toBe(500)
    expect(await res.json()).toMatchObject({ ok: false, code: "LIST_SKILLS_ERROR" })
  })
  it("rescan runs with the admin as actor", async () => {
    const res = await POST()
    expect(await res.json()).toMatchObject({ ok: true, data: { upserted: 2 } })
    expect(rescan).toHaveBeenCalledWith(expect.anything(), { actorId: "u1" })
  })
  it("rejects non-admin on all three routes", async () => {
    auth.mockResolvedValue(member)
    for (const call of [GET, POST, listRules]) expect((await call()).status).toBe(403)
  })
  it("passes through the auth error", async () => {
    auth.mockResolvedValue({ error: Response.json({ ok: false }, { status: 401 }) })
    expect((await GET()).status).toBe(401)
  })
  it("lists rule files for admin", async () => {
    expect(await (await listRules()).json()).toMatchObject({ ok: true, data: [{ file: "global.md" }] })
  })
})
