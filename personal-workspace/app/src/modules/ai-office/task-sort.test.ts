import { describe, expect, test } from "vitest"
import { compareTaskKeys, formatTaskStateLabel } from "./task-sort"

describe("compareTaskKeys", () => {
  test("sorts numeric suffixes naturally (TASK-101 < TASK-1001)", () => {
    expect(compareTaskKeys("TASK-101", "TASK-1001")).toBeLessThan(0)
    expect(compareTaskKeys("TASK-1001", "TASK-101")).toBeGreaterThan(0)
  })

  test("sorts a mixed list of task keys in natural numeric order", () => {
    const keys = ["TASK-1002", "TASK-2", "TASK-101", "TASK-10", "TASK-1001", "TASK-1"]
    expect([...keys].sort(compareTaskKeys)).toEqual([
      "TASK-1",
      "TASK-2",
      "TASK-10",
      "TASK-101",
      "TASK-1001",
      "TASK-1002",
    ])
  })

  test("returns 0 for identical keys and handles different prefixes", () => {
    expect(compareTaskKeys("TASK-101", "TASK-101")).toBe(0)
    expect(compareTaskKeys("ALPHA-2", "BETA-1")).toBeLessThan(0)
  })
})

describe("formatTaskStateLabel", () => {
  test("maps known task states to Vietnamese labels", () => {
    expect(formatTaskStateLabel("WAITING_APPROVAL")).toBe("Chờ duyệt")
    expect(formatTaskStateLabel("APPROVED")).toBe("Sẵn sàng")
    expect(formatTaskStateLabel("RUNNING")).toBe("Đang chạy")
    expect(formatTaskStateLabel("COMPLETED")).toBe("Xong")
    expect(formatTaskStateLabel("FAILED")).toBe("Lỗi")
    expect(formatTaskStateLabel("CANCELLED")).toBe("Đã hủy")
  })

  test("returns unknown states as is", () => {
    expect(formatTaskStateLabel("VERIFYING")).toBe("VERIFYING")
    expect(formatTaskStateLabel("PLANNED")).toBe("PLANNED")
  })

  test("maps states using custom dictionary labels when provided", () => {
    const enStates = {
      WAITING_APPROVAL: "Waiting approval",
      APPROVED: "Ready",
      COMPLETED: "Done",
      FAILED: "Failed",
    }
    expect(formatTaskStateLabel("WAITING_APPROVAL", enStates)).toBe("Waiting approval")
    expect(formatTaskStateLabel("APPROVED", enStates)).toBe("Ready")
    expect(formatTaskStateLabel("COMPLETED", enStates)).toBe("Done")
    expect(formatTaskStateLabel("CANCELLED", enStates)).toBe("CANCELLED")
  })
})
