import { describe, expect, it, vi } from "vitest"
import { getLatestEvents } from "./events"

describe("getLatestEvents", () => {
  it("queries the latest N events in desc order and returns them in ascending order", async () => {
    const mockFindMany = vi.fn().mockResolvedValue([
      {
        id: BigInt(105),
        projectId: "p1",
        requestId: "r1",
        taskId: null,
        runId: null,
        type: "run.completed",
        payload: { stage: "planning" },
        createdAt: new Date(105),
      },
      {
        id: BigInt(104),
        projectId: "p1",
        requestId: "r1",
        taskId: null,
        runId: null,
        type: "run.started",
        payload: { stage: "planning" },
        createdAt: new Date(104),
      },
      {
        id: BigInt(103),
        projectId: "p1",
        requestId: "r1",
        taskId: null,
        runId: null,
        type: "run.started",
        payload: { stage: "requirements" },
        createdAt: new Date(103),
      },
    ])

    const mockDb = {
      aiOfficeEvent: {
        findMany: mockFindMany,
      },
    }

    const events = await getLatestEvents("p1", 3, mockDb as never)

    expect(mockFindMany).toHaveBeenCalledWith({
      where: { projectId: "p1" },
      orderBy: { id: "desc" },
      take: 3,
    })

    // Ascending order check: 103 -> 104 -> 105
    expect(events.map((e) => e.id)).toEqual(["103", "104", "105"])
    expect(events[0].type).toBe("run.started")
    expect(events[0].payload.stage).toBe("requirements")
    expect(events[2].type).toBe("run.completed")
  })

  it("handles empty results safely", async () => {
    const mockFindMany = vi.fn().mockResolvedValue([])
    const mockDb = {
      aiOfficeEvent: {
        findMany: mockFindMany,
      },
    }

    const events = await getLatestEvents("p2", 50, mockDb as never)
    expect(events).toEqual([])
  })
})
