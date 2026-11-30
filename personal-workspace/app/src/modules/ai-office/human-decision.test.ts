import { describe, it, expect, vi } from "vitest"
vi.mock("./task-execution", () => ({ loadTaskExecution: vi.fn(async () => ({ allowedFiles: ["src/"] })) }))
vi.mock("./events", () => ({ recordEvent: vi.fn() }))
vi.mock("./audit", () => ({ recordAuditLog: vi.fn() }))
import { parseHumanFindings } from "./human-decision"

const review = `Verdict: changes

## SEC-A01 · npm runs dependency scripts
File: mekong-contractors/app/package.json
Problem: hook runs too late.
Fix: Add \`mekong-contractors/app/.npmrc\` with ignore-scripts=true.
Owner: human

## Q-02 · typo
File: a.ts
Problem: typo
Fix: rename
Owner: developer
`

describe("parseHumanFindings", () => {
  it("keeps only Owner: human findings and guesses new files from Fix", () => {
    const [f, ...rest] = parseHumanFindings(review, ["mekong-contractors/app/package.json"])
    expect(rest).toHaveLength(0)
    expect(f.title).toContain("SEC-A01")
    expect(f.scopeFiles).toEqual(["mekong-contractors/app/.npmrc"])
  })
  it("prefers explicit Scope: lines and drops files already approved", () => {
    const text = review.replace("Owner: human", "Scope: x/y.ts, a/b.ts\nOwner: human")
    expect(parseHumanFindings(text, ["a/b.ts"])[0].scopeFiles).toEqual(["x/y.ts"])
  })
})

// Events are backend-owned; agent handoff JSON is never a source of grants.
describe("scope grants", () => {
  it("new scope consumes only matching project/task/digest backend grants; legacy remains readable", async () => {
    const { approvedScopeGrants } = await import("./human-decision")
    const { scopeDigest } = await import("./file-scope")
    const digest = scopeDigest("p1", "t1", ["src/"])
    const trusted = { projectId: "p1", taskId: "t1", payload: { files: ["src/new.ts"], actorId: "human", digest, source: "backend-grant" } }
    const events = [trusted,
      { ...trusted, projectId: "p2", payload: { ...trusted.payload, files: ["wrong-project.ts"] } },
      { ...trusted, taskId: "t2", payload: { ...trusted.payload, files: ["wrong-task.ts"] } },
      { ...trusted, payload: { ...trusted.payload, digest: scopeDigest("p1", "t1", ["changed/"]), files: ["stale.ts"] } },
      { ...trusted, payload: { files: ["legacy.ts"] } },
      { ...trusted, payload: { ...trusted.payload, source: "agent", files: ["forged.ts"] } },
      { ...trusted, payload: { ...trusted.payload, source: "authenticated-session", files: ["old-label.ts"] } },
    ]
    const db = { aiOfficeEvent: { findMany: async () => events } } as never
    expect(await approvedScopeGrants(db, "t1", { projectId: "p1", digest })).toEqual(["src/new.ts"])
    expect(await approvedScopeGrants(db, "t1")).toContain("legacy.ts")
  })
})


describe("approveTaskScope", () => {
  it("records a backend grant bound to the current scope and normalizes safe paths", async () => {
    const { approveTaskScope } = await import("./human-decision")
    const { recordEvent } = await import("./events")
    const { scopeDigest } = await import("./file-scope")
    const tx = { aiOfficeTask: { findUnique: async () => ({ id: "t1", projectId: "p1", plan: {} }) } } as never
    expect(await approveTaskScope(tx, { taskId: "t1", projectId: "p1", actorId: "human", files: [".\\src\\new.ts", "../escape", "C:\\escape", "/escape", "src/new.ts"] })).toEqual(["src/new.ts"])
    expect(recordEvent).toHaveBeenCalledWith(tx, expect.objectContaining({ projectId: "p1", taskId: "t1", type: "task.scope_approved", payload: {
      files: ["src/new.ts"], actorId: "human", source: "backend-grant", digest: scopeDigest("p1", "t1", ["src/"]),
    } }))
    await expect(approveTaskScope(tx, { taskId: "t1", projectId: "other", actorId: "human", files: ["new.ts"] })).rejects.toThrow(/project/)
  })
})
