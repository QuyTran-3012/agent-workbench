import { describe, expect, it } from "vitest"
import { getActiveCourseTab, getCourseNavTabs } from "./course-nav"

describe("course-nav pure helpers", () => {
  describe("getCourseNavTabs", () => {
    it("includes Lab tab when firstLabLessonId is provided", () => {
      const tabs = getCourseNavTabs({ firstLabLessonId: "22" })
      expect(tabs.map((t) => t.id)).toEqual([
        "learn",
        "lab",
        "capstone",
        "quiz",
        "resources",
      ])
      const labTab = tabs.find((t) => t.id === "lab")
      expect(labTab?.href).toBe("/engineering-studio/lessons/22?tab=practice")
    })

    it("hides Lab tab when no lab lesson exists", () => {
      const tabsWithoutLab = getCourseNavTabs({ firstLabLessonId: null })
      expect(tabsWithoutLab.map((t) => t.id)).toEqual([
        "learn",
        "capstone",
        "quiz",
        "resources",
      ])

      const tabsDefault = getCourseNavTabs()
      expect(tabsDefault.map((t) => t.id)).toEqual([
        "learn",
        "capstone",
        "quiz",
        "resources",
      ])
    })

    it("marks Quiz tab as disabled with comingSoon badge", () => {
      const tabs = getCourseNavTabs({ firstLabLessonId: "22" })
      const quizTab = tabs.find((t) => t.id === "quiz")
      expect(quizTab?.disabled).toBe(true)
      expect(quizTab?.href).toBeUndefined()
      expect(quizTab?.badgeKey).toBe("comingSoon")
    })
  })

  describe("getActiveCourseTab", () => {
    it("returns 'learn' for /engineering-studio/lessons/22 without practice tab", () => {
      expect(getActiveCourseTab("/engineering-studio/lessons/22")).toBe("learn")
      expect(getActiveCourseTab("/engineering-studio/lessons/22", "?tab=code")).toBe("learn")
    })

    it("returns 'lab' when URL has tab=practice", () => {
      expect(getActiveCourseTab("/engineering-studio/lessons/22", "?tab=practice")).toBe("lab")
      expect(getActiveCourseTab("/engineering-studio/lessons/22", "tab=practice")).toBe("lab")
      expect(getActiveCourseTab("/engineering-studio/lessons/22", "practice")).toBe("lab")
      expect(
        getActiveCourseTab(
          "/engineering-studio/lessons/22",
          new URLSearchParams("tab=practice")
        )
      ).toBe("lab")
      expect(
        getActiveCourseTab("/engineering-studio/lessons/22", { tab: "practice" })
      ).toBe("lab")
    })

    it("returns 'capstone' for /engineering-studio/capstones/x prefix", () => {
      expect(getActiveCourseTab("/engineering-studio/capstones/x")).toBe("capstone")
      expect(getActiveCourseTab("/engineering-studio/capstones")).toBe("capstone")
    })

    it("returns 'resources' for /engineering-studio/resources prefix", () => {
      expect(getActiveCourseTab("/engineering-studio/resources")).toBe("resources")
      expect(getActiveCourseTab("/engineering-studio/resources/adr")).toBe("resources")
    })
  })
})
