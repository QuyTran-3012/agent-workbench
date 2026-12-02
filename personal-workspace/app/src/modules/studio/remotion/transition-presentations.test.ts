import { describe, expect, it } from "vitest"
import { TRANSITION_IDS, type TransitionId } from "./transitions"
import { getPresentation } from "./transition-presentations"

const SIZE = { width: 1080, height: 1920 }

describe("getPresentation", () => {
  it.each(TRANSITION_IDS)("returns a presentation with component for %s", (id) => {
    const pres = getPresentation(id, SIZE)
    expect(pres).toBeDefined()
    expect(pres.component).toBeDefined()
    expect(typeof pres.component).toBe("function")
  })

  it("passes composition dimensions to clock-wipe and iris", () => {
    const cw = getPresentation("clock-wipe", { width: 1920, height: 1080 })
    expect(cw.props).toMatchObject({ width: 1920, height: 1080 })

    const ir = getPresentation("iris", { width: 1920, height: 1080 })
    expect(ir.props).toMatchObject({ width: 1920, height: 1080 })
  })

  it("falls back to fade for unknown transition id", () => {
    const fadePres = getPresentation("fade", SIZE)
    const fallback = getPresentation("bogus" as TransitionId, SIZE)
    expect(fallback.component).toBe(fadePres.component)
  })
})
