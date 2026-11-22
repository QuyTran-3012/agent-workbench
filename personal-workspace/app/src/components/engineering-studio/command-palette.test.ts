import { describe, expect, it } from "vitest"

import {
  buildPaletteItems,
  calculateNextIndex,
  filterPaletteItems,
  type PaletteItem,
} from "./command-palette"

describe("command-palette pure helpers", () => {
  describe("buildPaletteItems", () => {
    it("builds items from lessons, capstones, and resources with vi locale", () => {
      const items = buildPaletteItems({
        lessons: [{ id: "01", title: "JavaScript Deep Fundamentals" }],
        capstones: [{ id: "01", title: "JavaScript Runtime Explorer" }],
        resources: [{ id: "debugging-checklist", title: "Debugging Checklist" }],
        locale: "vi",
      })

      expect(items).toHaveLength(3)
      expect(items[0]).toEqual({
        id: "01",
        title: "JavaScript Deep Fundamentals",
        category: "lesson",
        href: "/engineering-studio/lessons/01",
        badge: "Bài 01",
      })
      expect(items[1]).toEqual({
        id: "01",
        title: "JavaScript Runtime Explorer",
        category: "capstone",
        href: "/engineering-studio/capstones/01",
        badge: "Capstone 01",
      })
      expect(items[2]).toEqual({
        id: "debugging-checklist",
        title: "Debugging Checklist",
        category: "resource",
        href: "/engineering-studio/resources/debugging-checklist",
        badge: "Tài liệu",
      })
    })

    it("builds items with en locale badges", () => {
      const items = buildPaletteItems({
        lessons: [{ id: "02", title: "Event Loop" }],
        capstones: [{ id: "02", title: "React Dashboard" }],
        resources: [{ id: "adr-template", title: "ADR Template" }],
        locale: "en",
      })

      expect(items[0].badge).toBe("Lesson 02")
      expect(items[1].badge).toBe("Capstone 02")
      expect(items[2].badge).toBe("Resource")
    })

    it("handles empty arrays", () => {
      const items = buildPaletteItems({
        lessons: [],
        capstones: [],
        resources: [],
      })
      expect(items).toEqual([])
    })
  })

  describe("filterPaletteItems", () => {
    const sampleItems: PaletteItem[] = [
      {
        id: "01",
        title: "Kiến trúc hệ thống hướng sự kiện",
        category: "lesson",
        href: "/engineering-studio/lessons/01",
        badge: "Bài 01",
      },
      {
        id: "02",
        title: "Event Loop & Asynchronous Tasks",
        category: "lesson",
        href: "/engineering-studio/lessons/02",
        badge: "Bài 02",
      },
      {
        id: "01",
        title: "JavaScript Runtime Explorer",
        category: "capstone",
        href: "/engineering-studio/capstones/01",
        badge: "Capstone 01",
      },
      {
        id: "debugging-checklist",
        title: "Debugging Checklist",
        category: "resource",
        href: "/engineering-studio/resources/debugging-checklist",
        badge: "Tài liệu",
      },
    ]

    it("returns all items when query is empty or whitespace", () => {
      expect(filterPaletteItems(sampleItems, "")).toHaveLength(4)
      expect(filterPaletteItems(sampleItems, "   ")).toHaveLength(4)
    })

    it("filters diacritics-insensitively and case-insensitively", () => {
      const result = filterPaletteItems(sampleItems, "kien truc")
      expect(result).toHaveLength(1)
      expect(result[0].id).toBe("01")
      expect(result[0].category).toBe("lesson")
    })

    it("matches by item ID", () => {
      const result = filterPaletteItems(sampleItems, "02")
      expect(result).toHaveLength(1)
      expect(result[0].title).toBe("Event Loop & Asynchronous Tasks")
    })

    it("matches by category or badge", () => {
      const capstones = filterPaletteItems(sampleItems, "capstone")
      expect(capstones).toHaveLength(1)
      expect(capstones[0].category).toBe("capstone")

      const resources = filterPaletteItems(sampleItems, "tai lieu")
      expect(resources).toHaveLength(1)
      expect(resources[0].id).toBe("debugging-checklist")
    })

    it("returns empty array when nothing matches", () => {
      expect(filterPaletteItems(sampleItems, "nonexistent query")).toHaveLength(0)
    })
  })

  describe("calculateNextIndex", () => {
    it("returns -1 when totalItems is 0 or negative", () => {
      expect(calculateNextIndex(0, "down", 0)).toBe(-1)
      expect(calculateNextIndex(0, "up", 0)).toBe(-1)
      expect(calculateNextIndex(0, "down", -5)).toBe(-1)
    })

    it("navigates down with wrap-around", () => {
      const total = 3
      expect(calculateNextIndex(0, "down", total)).toBe(1)
      expect(calculateNextIndex(1, "down", total)).toBe(2)
      expect(calculateNextIndex(2, "down", total)).toBe(0) // wrap
      expect(calculateNextIndex(-1, "down", total)).toBe(0)
      expect(calculateNextIndex(5, "down", total)).toBe(0)
    })

    it("navigates up with wrap-around", () => {
      const total = 3
      expect(calculateNextIndex(2, "up", total)).toBe(1)
      expect(calculateNextIndex(1, "up", total)).toBe(0)
      expect(calculateNextIndex(0, "up", total)).toBe(2) // wrap
      expect(calculateNextIndex(-1, "up", total)).toBe(2)
      expect(calculateNextIndex(5, "up", total)).toBe(2)
    })

    it("handles single item array", () => {
      const total = 1
      expect(calculateNextIndex(0, "down", total)).toBe(0)
      expect(calculateNextIndex(0, "up", total)).toBe(0)
      expect(calculateNextIndex(-1, "down", total)).toBe(0)
    })
  })
})
