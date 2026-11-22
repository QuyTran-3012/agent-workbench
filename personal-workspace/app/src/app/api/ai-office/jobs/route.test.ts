import { describe, it, expect, vi, beforeEach } from "vitest"
import { GET } from "./route"
import * as accessModule from "@/modules/ai-office/access"
import * as listModule from "@/modules/jobs-monitor/list"
import * as summaryModule from "@/modules/jobs-monitor/summary"
import type { SessionUser } from "@/server/auth"
import type { JobsPage, JobsSummary } from "@/modules/jobs-monitor/types"

vi.mock("@/modules/jobs-monitor/list", () => ({
  listJobs: vi.fn(),
}))

vi.mock("@/modules/jobs-monitor/summary", () => ({
  getJobsSummary: vi.fn(),
}))

function mockUser(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "admin-1",
    name: "Admin User",
    email: "admin@example.com",
    role: "admin",
    banned: false,
    image: null,
    ...overrides,
  }
}

describe("GET /api/ai-office/jobs", () => {
  const mockPage: JobsPage = {
    rows: [],
    nextCursor: null,
  }

  const mockSummary: JobsSummary = {
    running: 2,
    queued: 1,
    stale: 0,
    failedLast24h: 3,
    workersDown: 0,
  }

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.mocked(listModule.listJobs).mockResolvedValue(mockPage)
    vi.mocked(summaryModule.getJobsSummary).mockResolvedValue(mockSummary)
  })

  it("returns 401 when unauthenticated", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      error: Response.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 },
      ) as unknown as Response & { error: true },
    })

    const req = new Request("http://localhost/api/ai-office/jobs")
    const res = await GET(req)
    expect(res.status).toBe(401)
    const json = await res.json()
    expect(json.ok).toBe(false)
    expect(json.error).toBe("Unauthorized")
  })

  it("returns 403 when user is not admin", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "user" }),
    })

    const req = new Request("http://localhost/api/ai-office/jobs")
    const res = await GET(req)
    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.ok).toBe(false)
    expect(json.error).toBe("Forbidden")
  })

  it("returns 403 when admin is banned", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin", banned: true }),
    })

    const req = new Request("http://localhost/api/ai-office/jobs")
    const res = await GET(req)
    expect(res.status).toBe(403)
    const json = await res.json()
    expect(json.ok).toBe(false)
    expect(json.error).toBe("Forbidden")
  })

  it("returns 400 for invalid query parameters (view, source, status, from, to, limit)", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    // invalid view
    let res = await GET(new Request("http://localhost/api/ai-office/jobs?view=bogus"))
    expect(res.status).toBe(400)
    let json = await res.json()
    expect(json.error).toMatch(/view/)

    // invalid source
    res = await GET(new Request("http://localhost/api/ai-office/jobs?source=bogus"))
    expect(res.status).toBe(400)
    json = await res.json()
    expect(json.error).toMatch(/source/)

    // invalid status
    res = await GET(new Request("http://localhost/api/ai-office/jobs?status=bogus"))
    expect(res.status).toBe(400)
    json = await res.json()
    expect(json.error).toMatch(/status/)

    // invalid from
    res = await GET(new Request("http://localhost/api/ai-office/jobs?from=not-a-date"))
    expect(res.status).toBe(400)
    json = await res.json()
    expect(json.error).toMatch(/from/)

    // invalid to
    res = await GET(new Request("http://localhost/api/ai-office/jobs?to=not-a-date"))
    expect(res.status).toBe(400)
    json = await res.json()
    expect(json.error).toMatch(/to/)

    // invalid limit
    res = await GET(new Request("http://localhost/api/ai-office/jobs?limit=not-a-number"))
    expect(res.status).toBe(400)
    json = await res.json()
    expect(json.error).toMatch(/limit/)
  })

  it("returns 200 with page and summary for default running view without cursor", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    const req = new Request("http://localhost/api/ai-office/jobs")
    const res = await GET(req)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.page).toEqual(mockPage)
    expect(json.data.summary).toEqual(mockSummary)

    expect(listModule.listJobs).toHaveBeenCalledWith(
      expect.objectContaining({
        view: "running",
        source: null,
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 50,
        after: null,
      }),
      expect.any(Date),
    )
    expect(summaryModule.getJobsSummary).toHaveBeenCalled()
  })

  it("returns 200 with summary when view is history and cursor is empty", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    const req = new Request("http://localhost/api/ai-office/jobs?view=history")
    const res = await GET(req)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.page).toEqual(mockPage)
    expect(json.data.summary).toEqual(mockSummary)
    expect(summaryModule.getJobsSummary).toHaveBeenCalled()
  })

  it("returns 200 without summary when view is history and cursor is provided", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    // encoded cursor
    const cursor = Buffer.from(
      JSON.stringify({ t: "2026-11-22T10:00:00.000Z", id: "j1" }),
      "utf-8",
    ).toString("base64url")

    const req = new Request(
      `http://localhost/api/ai-office/jobs?view=history&cursor=${cursor}`,
    )
    const res = await GET(req)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.data.page).toEqual(mockPage)
    expect(json.data.summary).toBeUndefined()
    expect(summaryModule.getJobsSummary).not.toHaveBeenCalled()
  })

  it("clamps limit between 1 and 100", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })

    await GET(new Request("http://localhost/api/ai-office/jobs?limit=500"))
    expect(listModule.listJobs).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 100 }),
      expect.any(Date),
    )

    await GET(new Request("http://localhost/api/ai-office/jobs?limit=0"))
    expect(listModule.listJobs).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 1 }),
      expect.any(Date),
    )
  })

  it("returns 500 when listJobs throws unexpected error", async () => {
    vi.spyOn(accessModule, "requireAiOfficeApiUser").mockResolvedValue({
      user: mockUser({ role: "admin" }),
    })
    vi.mocked(listModule.listJobs).mockRejectedValue(new Error("DB failure"))

    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    const req = new Request("http://localhost/api/ai-office/jobs")
    const res = await GET(req)
    expect(res.status).toBe(500)
    const json = await res.json()
    expect(json.ok).toBe(false)
    expect(json.error).toBe("Internal Server Error")
    expect(consoleSpy).toHaveBeenCalled()
  })
})
