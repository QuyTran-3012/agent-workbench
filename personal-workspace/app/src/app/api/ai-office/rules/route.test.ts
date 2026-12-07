import { describe, it, expect, vi } from "vitest"
import { NextRequest } from "next/server"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office/access"
import * as policyModule from "@/modules/ai-office/policy"
import type { SessionUser } from "@/server/auth"

const user = (role: string) => ({ id: "u", name: "U", email: "u@example.com", role, banned: false, image: null }) as SessionUser

describe("GET /api/ai-office/rules", () => {
  const listed = [
    { file: "core.md", sha256: "a".repeat(64), roles: ["*"], id: "core", version: 1, layer: "core" as const, summary: "S", required: true, content: "BODY-LEAK" },
  ]

  it("rejects non-admin users and does not read rules", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({ user: user("user") })
    const spy = vi.spyOn(policyModule, "listRuleFiles")
    spy.mockClear()
    const res = await GET(new NextRequest("http://localhost/api/ai-office/rules"))
    expect(res.status).toBe(403)
    expect(spy).not.toHaveBeenCalled()
  })

  it("default response keeps the array shape", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({ user: user("admin") })
    vi.spyOn(policyModule, "listRuleFiles").mockResolvedValue(listed)
    const json = await (await GET(new NextRequest("http://localhost/api/ai-office/rules"))).json()
    expect(Array.isArray(json.data)).toBe(true)
  })

  it("include=catalogue returns a bounded body-free view", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({ user: user("admin") })
    vi.spyOn(policyModule, "listRuleFiles").mockResolvedValue(listed)
    const json = await (await GET(new NextRequest("http://localhost/api/ai-office/rules?include=catalogue"))).json()
    expect(json.data.total).toBe(1)
    expect(json.data.entries[0].id).toBe("core")
    expect(JSON.stringify(json)).not.toContain("BODY-LEAK")
  })

  it("returns 500 when rules are unreadable", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({ user: user("admin") })
    vi.spyOn(policyModule, "listRuleFiles").mockRejectedValue(new Error("boom"))
    const res = await GET(new NextRequest("http://localhost/api/ai-office/rules"))
    expect(res.status).toBe(500)
  })
})
