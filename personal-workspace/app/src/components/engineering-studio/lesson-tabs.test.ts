import { describe, expect, it } from "vitest"
import type { TabRules } from "@/modules/engineering-studio/catalog"
import {
  getAvailableTabs,
  mergeIntroIntoGrouped,
  prepareLessonTabs,
  resolveActiveTab,
} from "./lesson-tabs"

const sampleRules: TabRules = {
  numbered: {
    code: [4],
    practice: [7],
    quiz: [10],
    references: [12],
  },
  named: [
    { tab: "quiz", pattern: "kiểm tra|quiz" },
    { tab: "code", pattern: "^code" },
    { tab: "practice", pattern: "thực hành|debugging lab" },
    { tab: "references", pattern: "tài liệu tham khảo" },
  ],
}

describe("lesson-tabs helper", () => {
  describe("mergeIntroIntoGrouped", () => {
    it("prepends non-empty intro to the content tab", () => {
      const initial = {
        content: [{ heading: "Mục 1", markdown: "Nội dung 1", tab: "content" as const }],
        code: [],
        practice: [],
        quiz: [],
        references: [],
      }

      const result = mergeIntroIntoGrouped("Lời mở đầu bài học", initial)
      expect(result.content).toHaveLength(2)
      expect(result.content[0]).toEqual({
        heading: "",
        markdown: "Lời mở đầu bài học",
        tab: "content",
      })
      expect(result.content[1]).toEqual({
        heading: "Mục 1",
        markdown: "Nội dung 1",
        tab: "content",
      })
    })

    it("does not add section when intro is empty or whitespace", () => {
      const initial = {
        content: [{ heading: "Mục 1", markdown: "Nội dung 1", tab: "content" as const }],
        code: [],
        practice: [],
        quiz: [],
        references: [],
      }

      const resultEmpty = mergeIntroIntoGrouped("", initial)
      expect(resultEmpty.content).toHaveLength(1)

      const resultWhitespace = mergeIntroIntoGrouped("   \n  ", initial)
      expect(resultWhitespace.content).toHaveLength(1)

      const resultNull = mergeIntroIntoGrouped(null, initial)
      expect(resultNull.content).toHaveLength(1)
    })
  })

  describe("getAvailableTabs", () => {
    it("returns only tabs with at least one section", () => {
      const grouped = {
        content: [{ heading: "1. Intro", markdown: "text", tab: "content" as const }],
        code: [{ heading: "4. Code", markdown: "code", tab: "code" as const }],
        practice: [],
        quiz: [],
        references: [],
      }

      expect(getAvailableTabs(grouped)).toEqual(["content", "code"])
    })

    it("falls back to ['content'] if all tabs are empty", () => {
      const emptyGrouped = {
        content: [],
        code: [],
        practice: [],
        quiz: [],
        references: [],
      }

      expect(getAvailableTabs(emptyGrouped)).toEqual(["content"])
    })

    it("includes quiz tab when hasQuiz is true even if quiz sections are empty", () => {
      const grouped = {
        content: [{ heading: "1. Intro", markdown: "text", tab: "content" as const }],
        code: [],
        practice: [],
        quiz: [],
        references: [],
      }

      expect(getAvailableTabs(grouped, true)).toEqual(["content", "quiz"])
    })

    it("includes code tab when hasExamples is true even if code sections are empty", () => {
      const grouped = {
        content: [{ heading: "1. Intro", markdown: "text", tab: "content" as const }],
        code: [],
        practice: [],
        quiz: [],
        references: [],
      }

      expect(getAvailableTabs(grouped, false, true)).toEqual(["content", "code"])
    })
  })

  describe("resolveActiveTab", () => {
    const available = ["content", "code", "quiz"] as const

    it("defaults to content when requested tab is undefined or empty", () => {
      expect(resolveActiveTab(undefined, [...available])).toBe("content")
      expect(resolveActiveTab(null, [...available])).toBe("content")
      expect(resolveActiveTab("", [...available])).toBe("content")
    })

    it("returns requested tab if it is a valid available tab", () => {
      expect(resolveActiveTab("code", [...available])).toBe("code")
      expect(resolveActiveTab("quiz", [...available])).toBe("quiz")
    })

    it("falls back to content when requested tab is unknown", () => {
      expect(resolveActiveTab("invalid-tab", [...available])).toBe("content")
      expect(resolveActiveTab("random", [...available])).toBe("content")
    })

    it("falls back to content when requested tab is valid but empty/unavailable", () => {
      expect(resolveActiveTab("practice", [...available])).toBe("content")
      expect(resolveActiveTab("references", [...available])).toBe("content")
    })

    it("falls back to first available tab when content itself is unavailable", () => {
      expect(resolveActiveTab("content", ["code", "quiz"])).toBe("code")
    })
  })

  describe("prepareLessonTabs", () => {
    it("correctly integrates section splitting, intro merging, and tab resolution", () => {
      const sections = [
        { heading: "1. Tổng quan", markdown: "Chi tiết mục 1" },
        { heading: "4. Code mẫu", markdown: "console.log('test')" },
        { heading: "7. Bài thực hành", markdown: "Thực hành lab" },
      ]

      const result = prepareLessonTabs({
        intro: "Giới thiệu chung",
        sections,
        format: "numbered",
        tabRules: sampleRules,
        requestedTab: "code",
      })

      expect(result.availableTabs).toEqual(["content", "code", "practice"])
      expect(result.activeTab).toBe("code")
      expect(result.activeSections).toHaveLength(1)
      expect(result.activeSections[0].heading).toBe("4. Code mẫu")

      // Check content tab has intro prepended
      expect(result.groupedSections.content).toHaveLength(2)
      expect(result.groupedSections.content[0].markdown).toBe("Giới thiệu chung")
      expect(result.groupedSections.content[1].heading).toBe("1. Tổng quan")
    })

    it("falls back to content tab when requested tab is invalid or unavailable", () => {
      const sections = [
        { heading: "1. Tổng quan", markdown: "Chi tiết mục 1" },
      ]

      const result = prepareLessonTabs({
        intro: null,
        sections,
        format: "numbered",
        tabRules: sampleRules,
        requestedTab: "quiz",
      })

      expect(result.availableTabs).toEqual(["content"])
      expect(result.activeTab).toBe("content")
      expect(result.activeSections).toHaveLength(1)
      expect(result.activeSections[0].heading).toBe("1. Tổng quan")
    })

    it("makes quiz tab available and active when hasQuiz is true", () => {
      const sections = [
        { heading: "1. Tổng quan", markdown: "Chi tiết mục 1" },
      ]

      const result = prepareLessonTabs({
        intro: null,
        sections,
        format: "numbered",
        tabRules: sampleRules,
        requestedTab: "quiz",
        hasQuiz: true,
      })

      expect(result.availableTabs).toEqual(["content", "quiz"])
      expect(result.activeTab).toBe("quiz")
      expect(result.activeSections).toHaveLength(0)
    })

    it("makes code tab available and active when hasExamples is true", () => {
      const sections = [
        { heading: "1. Tổng quan", markdown: "Chi tiết mục 1" },
      ]

      const result = prepareLessonTabs({
        intro: null,
        sections,
        format: "numbered",
        tabRules: sampleRules,
        requestedTab: "code",
        hasExamples: true,
      })

      expect(result.availableTabs).toEqual(["content", "code"])
      expect(result.activeTab).toBe("code")
      expect(result.activeSections).toHaveLength(0)
    })
  })
})
