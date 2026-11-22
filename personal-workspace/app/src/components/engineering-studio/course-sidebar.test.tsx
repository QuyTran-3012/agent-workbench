import { describe, expect, test } from "vitest"
import { CheckCircle2, Circle, MinusCircle } from "lucide-react"

import {
  filterLessons,
  getStatusIconConfig,
  normalizeSearchText,
} from "./course-sidebar"
import type { SidebarLevel } from "./sidebar-types"

describe("course-sidebar pure helpers", () => {
  const sampleLevels: SidebarLevel[] = [
    {
      id: "level-1",
      title: "Senior Frontend",
      groups: [
        {
          id: "g1",
          numeral: "I",
          title: "JavaScript & Browser",
          range: "01-03",
          lessons: [
            {
              id: "01",
              title: "JavaScript Deep Fundamentals",
              status: "completed",
            },
            {
              id: "02",
              title: "Event Loop & Asynchronous Tasks",
              status: "learning",
            },
          ],
        },
      ],
    },
    {
      id: "level-2",
      title: "Advanced Engineering",
      groups: [
        {
          id: "g2",
          numeral: "II",
          title: "Backend & Systems",
          range: "04-06",
          lessons: [
            {
              id: "04",
              title: "Distributed Systems & Kafka",
              status: "not_started",
            },
          ],
        },
      ],
    },
  ]

  test("normalizeSearchText removes diacritics and lowercases", () => {
    expect(normalizeSearchText("BÀI THỰC HÀNH")).toBe("bai thuc hanh")
    expect(normalizeSearchText("Khóa Học")).toBe("khoa hoc")
    expect(normalizeSearchText("Event Loop")).toBe("event loop")
  })

  test("filterLessons returns all levels when query is empty", () => {
    const result = filterLessons(sampleLevels, "   ")
    expect(result).toHaveLength(2)
    expect(result[0].groups[0].lessons).toHaveLength(2)
  })

  test("filterLessons matches lesson by id", () => {
    const result = filterLessons(sampleLevels, "04")
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe("level-2")
    expect(result[0].groups[0].lessons).toHaveLength(1)
    expect(result[0].groups[0].lessons[0].id).toBe("04")
  })

  test("filterLessons matches lesson by title diacritics-insensitively", () => {
    const result = filterLessons(sampleLevels, "event loop")
    expect(result).toHaveLength(1)
    expect(result[0].groups[0].lessons).toHaveLength(1)
    expect(result[0].groups[0].lessons[0].id).toBe("02")
  })

  test("filterLessons drops empty groups and empty levels", () => {
    const result = filterLessons(sampleLevels, "NonExistent")
    expect(result).toHaveLength(0)
  })

  test("getStatusIconConfig maps statuses to correct icons and colors", () => {
    const completed = getStatusIconConfig("completed")
    expect(completed.icon).toBe(CheckCircle2)
    expect(completed.className).toContain("#22C55E")
    expect(completed.labelKey).toBe("completed")

    const learning = getStatusIconConfig("learning")
    expect(learning.icon).toBe(MinusCircle)
    expect(learning.className).toContain("#2DD4BF")
    expect(learning.labelKey).toBe("learning")

    const notStarted = getStatusIconConfig("not_started")
    expect(notStarted.icon).toBe(Circle)
    expect(notStarted.labelKey).toBe("notStarted")
  })
})
