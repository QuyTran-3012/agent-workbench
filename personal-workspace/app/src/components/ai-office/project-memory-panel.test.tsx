import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { dictionaries } from "@/lib/i18n"
import {
  MemoryPanelController,
  MemoryPanelView,
  type MemoryPanelState,
} from "./project-memory-panel"

const vi = dictionaries.vi.aiOffice.rules.memory
const en = dictionaries.en.aiOffice.rules.memory
const DIGEST = "a".repeat(64)
const projects = [
  { id: "p1", name: "Alpha" },
  { id: "p2", name: "Beta" },
]
const overview = {
  indexDigest: DIGEST,
  accepted: [{ id: "m1", version: 1, kind: "lesson", summary: "Use pnpm", status: "accepted" as const }],
  candidates: [
    {
      candidateId: "c1", summary: "Prefer small PRs", lesson: "Prefer small PRs. HIDDEN TAIL after the summary",
      evidence: ["ci log"], tags: ["git"], files: ["app/**"], state: "pending-review" as const, quarantineReasons: [],
    },
    {
      candidateId: "q1", summary: "SECRET LESSON TEXT", lesson: "", evidence: [], tags: [], files: [],
      state: "candidate" as const, quarantineReasons: ["secret" as const],
    },
  ],
  candidateTotal: 2,
  truncated: false,
}
const base: MemoryPanelState = {
  projectId: "p1",
  status: "ready",
  overview,
  pendingId: null,
  notes: {},
  messages: {},
}
const html = (state: Partial<MemoryPanelState>, labels = vi) =>
  renderToString(<MemoryPanelView projects={projects} labels={labels} state={{ ...base, ...state }} />).replace(
    /<!-- -->/g,
    ""
  )

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }))

describe("ProjectMemoryPanel static render", () => {
  it("shows loading, empty, error and permission-denied states", () => {
    expect(html({ status: "loading", overview: null })).toContain(vi.loading)
    expect(html({ overview: { ...overview, accepted: [], candidates: [] } })).toContain(vi.empty)
    expect(html({ status: "error", overview: null })).toContain(vi.error)
    expect(html({ status: "denied", overview: null })).toContain(vi.denied)
    expect(html({ status: "notfound", overview: null })).toContain(vi.notFound)
  })

  it("selected entries are not labelled loaded", () => {
    for (const [out, l] of [[html({}), vi], [html({}, en), en]] as const) {
      expect(out).toContain(l.selectedHeading)
      expect(out.toLowerCase()).not.toMatch(/đã nạp|loaded into/)
      expect(l.selectedHeading.toLowerCase()).not.toContain("loaded")
      expect(l.selectedHeading.toLowerCase()).not.toContain("nạp")
    }
  })

  it("quarantined candidates show reasons only and offer no accept action", () => {
    const out = html({})
    expect(out).not.toContain("SECRET LESSON TEXT")
    expect(out).toContain(vi.quarantineReasons.secret)
    // only the pending-review candidate gets action buttons
    expect(out.match(new RegExp(`>${vi.accept}<`, "g"))).toHaveLength(1)
  })

  it("shows the full lesson, evidence, tags and files the reviewer approves", () => {
    const out = html({})
    for (const text of ["HIDDEN TAIL after the summary", "ci log", "git", "app/**", vi.evidenceLabel]) {
      expect(out).toContain(text)
    }
  })

  it("offers withdraw only for an unintegrated patch", () => {
    expect(html({})).not.toContain(vi.withdraw)
    const withPatch = { ...overview, candidates: [{ ...overview.candidates[0], state: "reviewed-patch" as const }] }
    const out = html({ overview: withPatch })
    expect(out).toContain(vi.withdraw)
    expect(out).not.toContain(`>${vi.accept}<`)
  })

  it("disables the buttons while a review is pending", () => {
    const out = html({ pendingId: "c1" })
    expect(out).toContain(vi.pending)
    expect(out).toMatch(/<button[^>]*disabled=""[^>]*>Đang gửi/)
  })

  it("shows the not-integrated message after accept", () => {
    const out = html({ messages: { c1: "accepted" } })
    expect(out).toContain("chưa tích hợp, chưa active")
    expect(out.toLowerCase()).not.toContain("đã tích hợp")
  })
})

describe("MemoryPanelController", () => {
  it("switching project ignores a late response from the previous project", async () => {
    let resolveFirst!: (r: Response) => void
    const calls: string[] = []
    const fetcher = ((url: string) => {
      calls.push(url)
      if (url.includes("/p1/")) return new Promise<Response>((r) => (resolveFirst = r))
      return json(200, { ok: true, overview: { ...overview, indexDigest: "b".repeat(64), accepted: [] } })
    }) as unknown as typeof fetch
    const c = new MemoryPanelController(fetcher)
    const first = c.selectProject("p1")
    await c.selectProject("p2")
    resolveFirst(new Response(JSON.stringify({ ok: true, overview }), { status: 200 }))
    await first
    expect(c.getState().projectId).toBe("p2")
    expect(c.getState().overview?.indexDigest).toBe("b".repeat(64))
  })

  it("maps 401/403/404/500 to denied, notfound and error", async () => {
    for (const [status, expected] of [[401, "denied"], [403, "denied"], [404, "notfound"], [500, "error"]] as const) {
      const c = new MemoryPanelController((() => json(status, { ok: false })) as unknown as typeof fetch)
      await c.selectProject("p1")
      expect(c.getState().status).toBe(expected)
    }
  })

  it("accept is single-flight, sends only allowed fields, and reports not integrated", async () => {
    const posts: Array<{ url: string; body: Record<string, unknown> }> = []
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const fetcher = (async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        posts.push({ url, body: JSON.parse(String(init.body)) })
        await gate
        return new Response(JSON.stringify({ ok: true, outcome: "patch_created", patchArtifactId: "patch-1" }), { status: 200 })
      }
      return new Response(JSON.stringify({ ok: true, overview }), { status: 200 })
    }) as unknown as typeof fetch
    const c = new MemoryPanelController(fetcher)
    await c.selectProject("p1")
    c.setNote("c1", "  looks good ")
    const p = c.review("c1", "accept")
    expect(c.getState().pendingId).toBe("c1")
    void c.review("c1", "accept") // second click while pending is ignored
    release()
    await p
    expect(posts).toHaveLength(1)
    expect(posts[0].url).toBe("/api/ai-office/projects/p1/memory/review")
    expect(posts[0].body).toEqual({
      candidateId: "c1",
      decision: "accept",
      expectedIndexDigest: DIGEST,
      note: "looks good",
    })
    expect(c.getState().pendingId).toBeNull()
    expect(c.getState().messages.c1).toBe("accepted")
  })

  it("withdraw posts decision withdraw, reports withdrawn and reloads", async () => {
    const posts: Array<Record<string, unknown>> = []
    let gets = 0
    const fetcher = (async (_u: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        posts.push(JSON.parse(String(init.body)))
        return new Response(JSON.stringify({ ok: true, outcome: "withdrawn" }), { status: 200 })
      }
      gets++
      return new Response(JSON.stringify({ ok: true, overview }), { status: 200 })
    }) as unknown as typeof fetch
    const c = new MemoryPanelController(fetcher)
    await c.selectProject("p1")
    await c.review("c1", "withdraw")
    expect(posts[0]).toMatchObject({ candidateId: "c1", decision: "withdraw" })
    expect(c.getState().messages.c1).toBe("withdrawn")
    expect(gets).toBe(2)
  })

  it("409 shows a refresh message and keeps the reviewer's note text", async () => {
    const fetcher = (async (_u: string, init?: RequestInit) =>
      init?.method === "POST"
        ? new Response(JSON.stringify({ ok: false, outcome: "conflict" }), { status: 409 })
        : new Response(JSON.stringify({ ok: true, overview }), { status: 200 })) as unknown as typeof fetch
    const c = new MemoryPanelController(fetcher)
    await c.selectProject("p1")
    c.setNote("c1", "my note")
    await c.review("c1", "accept")
    expect(c.getState().messages.c1).toBe("conflict")
    expect(c.getState().notes.c1).toBe("my note")
    const out = html({ ...c.getState() })
    expect(out).toContain(vi.conflictMessage)
    expect(out).toContain("my note")
  })

  it("review result for a previous project is ignored after switching", async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const fetcher = (async (_u: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        await gate
        return new Response(JSON.stringify({ ok: true, outcome: "patch_created" }), { status: 200 })
      }
      return new Response(JSON.stringify({ ok: true, overview }), { status: 200 })
    }) as unknown as typeof fetch
    const c = new MemoryPanelController(fetcher)
    await c.selectProject("p1")
    const p = c.review("c1", "accept")
    await c.selectProject("p2")
    release()
    await p
    expect(c.getState().messages).toEqual({})
  })
})
