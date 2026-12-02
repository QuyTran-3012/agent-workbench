import { describe, expect, it } from "vitest"
import {
  DEFAULT_TRANSITION,
  HTML_IN_CANVAS,
  TRANSITIONS,
  TRANSITION_IDS,
  parseTransition,
  resolveSceneTransitions,
  selectableTransitions,
} from "./transitions"

const EXPECTED_HTML_IN_CANVAS_IDS = [
  "book-flip",
  "cross-zoom",
  "crosswarp",
  "dissolve",
  "dreamy-zoom",
  "swap",
  "ripple",
  "film-burn",
  "blur-slide",
  "zoom-blur",
  "linear-blur",
  "zoom-in-out",
] as const

const EXPECTED_CSS_IDS = [
  "fade",
  "slide",
  "wipe",
  "flip",
  "clock-wipe",
  "iris",
  "cube",
  "push-cut",
] as const

describe("transitions catalog", () => {
  it("TRANSITION_IDS has 20 unique ids", () => {
    expect(TRANSITION_IDS).toHaveLength(20)
    expect(new Set(TRANSITION_IDS).size).toBe(20)
    expect(DEFAULT_TRANSITION).toBe("fade")
  })

  it("TRANSITIONS has one entry per id with 12 needsHtmlInCanvas entries", () => {
    expect(TRANSITIONS).toHaveLength(20)
    expect(new Set(TRANSITIONS.map((t) => t.id))).toEqual(new Set(TRANSITION_IDS))

    const htmlInCanvasIds = TRANSITIONS.filter((t) => t.needsHtmlInCanvas).map((t) => t.id)
    const cssIds = TRANSITIONS.filter((t) => !t.needsHtmlInCanvas).map((t) => t.id)

    expect(htmlInCanvasIds).toHaveLength(12)
    expect(new Set(htmlInCanvasIds)).toEqual(new Set(EXPECTED_HTML_IN_CANVAS_IDS))
    expect(cssIds).toHaveLength(8)
    expect(new Set(cssIds)).toEqual(new Set(EXPECTED_CSS_IDS))

    for (const item of TRANSITIONS) {
      expect(item.name.trim().length).toBeGreaterThan(0)
      expect(item.desc.trim().length).toBeGreaterThan(0)
    }
  })

  it("HTML_IN_CANVAS is none and selectableTransitions returns only the 8 CSS transitions", () => {
    expect(HTML_IN_CANVAS).toBe("none")
    const selectable = selectableTransitions()
    expect(selectable).toHaveLength(8)
    expect(selectable.every((t) => !t.needsHtmlInCanvas)).toBe(true)
    expect(new Set(selectable.map((t) => t.id))).toEqual(new Set(EXPECTED_CSS_IDS))
  })

  it("parseTransition returns valid id or falls back to fade", () => {
    expect(parseTransition("dissolve")).toBe("dissolve")
    expect(parseTransition("iris")).toBe("iris")
    expect(parseTransition("bogus")).toBe("fade")
    expect(parseTransition("")).toBe("fade")
    expect(parseTransition(null)).toBe("fade")
    expect(parseTransition(undefined)).toBe("fade")
    expect(parseTransition(123)).toBe("fade")
  })

  it("resolveSceneTransitions resolves per-scene overrides and video fallback", () => {
    expect(resolveSceneTransitions("slide", [null, "iris", "bogus", undefined])).toEqual([
      "slide",
      "iris",
      "slide",
      "slide",
    ])
    expect(resolveSceneTransitions("bogus", [])).toEqual([])
    expect(resolveSceneTransitions(undefined, [null])).toEqual(["fade"])
    expect(resolveSceneTransitions("slide", [null, "fade"])).toEqual(["slide", "fade"])
    expect(resolveSceneTransitions("bogus", ["cube", ""])).toEqual(["cube", "fade"])
  })
})
