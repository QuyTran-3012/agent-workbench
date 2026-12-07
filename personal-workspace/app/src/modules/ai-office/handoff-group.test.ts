import { describe, expect, it } from "vitest"
import { groupHandoffs, type GroupableHandoff } from "./handoff-group"

function makeHandoff(
  id: string,
  fromRole: string,
  toRole: string,
  status: string,
  validatedAt?: string | null
): GroupableHandoff {
  return { id, fromRole, toRole, status, validatedAt }
}

describe("groupHandoffs", () => {
  it("returns empty array for empty input", () => {
    expect(groupHandoffs([])).toEqual([])
  })

  it("keeps the latest attempt per (from -> to) pair and counts older ones", () => {
    const items = [
      makeHandoff("h1", "implementation", "verification", "rejected", "2026-11-29T09:00:00Z"),
      makeHandoff("h2", "implementation", "verification", "rejected", "2026-11-29T09:10:00Z"),
      makeHandoff("h3", "implementation", "verification", "accepted", "2026-11-29T09:20:00Z"),
      makeHandoff("h4", "verification", "security", "accepted", "2026-11-29T09:25:00Z"),
    ]

    const groups = groupHandoffs(items)
    expect(groups).toHaveLength(2)

    expect(groups[0].key).toBe("implementation->verification")
    expect(groups[0].latest.id).toBe("h3")
    expect(groups[0].latest.status).toBe("accepted")
    expect(groups[0].older.map((h) => h.id)).toEqual(["h2", "h1"])
    expect(groups[0].totalCount).toBe(3)
    expect(groups[0].isRejected).toBe(false)

    expect(groups[1].key).toBe("verification->security")
    expect(groups[1].latest.id).toBe("h4")
    expect(groups[1].older).toEqual([])
    expect(groups[1].totalCount).toBe(1)
    expect(groups[1].isRejected).toBe(false)
  })

  it("sorts rejected pairs first while preserving relative order within each bucket", () => {
    const items = [
      makeHandoff("h1", "implementation", "verification", "accepted", "2026-11-29T10:00:00Z"),
      makeHandoff("h2", "verification", "security", "rejected", "2026-11-29T10:05:00Z"),
      makeHandoff("h3", "security", "final-review", "accepted", "2026-11-29T10:10:00Z"),
      makeHandoff("h4", "final-review", "git", "rejected", "2026-11-29T10:15:00Z"),
    ]

    const groups = groupHandoffs(items)
    expect(groups.map((g) => g.key)).toEqual([
      "verification->security",
      "final-review->git",
      "implementation->verification",
      "security->final-review",
    ])
    expect(groups[0].isRejected).toBe(true)
    expect(groups[1].isRejected).toBe(true)
    expect(groups[2].isRejected).toBe(false)
    expect(groups[3].isRejected).toBe(false)
  })

  it("handles missing validatedAt by preserving input order", () => {
    const items = [
      makeHandoff("h1", "developer", "qa", "accepted", null),
      makeHandoff("h2", "developer", "qa", "rejected", null),
    ]

    const groups = groupHandoffs(items)
    expect(groups).toHaveLength(1)
    expect(groups[0].latest.id).toBe("h1")
    expect(groups[0].older.map((h) => h.id)).toEqual(["h2"])
  })
})
