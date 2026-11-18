import { describe, expect, it } from "vitest"
import { buildImagePrompt, frameRatio } from "./image-prompt"

describe("frameRatio", () => {
  it("fullbleed follows the video, framed is 100% x 80% of it", () => {
    expect(frameRatio("fullbleed", "9:16")).toBe("9:16")
    expect(frameRatio("framed", "9:16")).toBe("45:64")
    expect(frameRatio("framed", "16:9")).toBe("20:9")
  })

  it("writes the computed ratio into the prompt (also for 'Khung dọc 9:16')", () => {
    const p = buildImagePrompt("Khung dọc 9:16, cận cảnh tay", { masterPrompt: "dreamy, vertical 9:16, no text" }, "9:16", "45:64")
    expect(p).toMatch(/^Khung hình dọc 45:64, cận cảnh/)
    expect(p).toContain("vertical 45:64")
    expect(p.split("\n\n")[0]).not.toContain("9:16")
  })
})

describe("buildImagePrompt master prompt", () => {
  it("rewrites the master prompt's vertical 9:16 for a landscape frame", () => {
    const style = { masterPrompt: "ink wash, vertical 9:16 composition" }
    expect(buildImagePrompt("x", style, "16:9")).toContain("horizontal 16:9")
  })
})

describe("buildImagePrompt frame wording in the scene visual", () => {
  it("rewrites the frame the script wrote into the visual", () => {
    expect(buildImagePrompt("Khung hình dọc 9:16, cận cảnh tách gốm", null, "16:9")).toMatch(/^Khung hình ngang 16:9, cận cảnh/)
    expect(buildImagePrompt("A vertical 9:16 shot of a cup", null, "16:9")).toContain("horizontal 16:9")
    expect(buildImagePrompt("Khung hình ngang 16:9, tách gốm", null, "9:16")).toMatch(/^Khung hình dọc 9:16,/)
  })
})

describe("buildImagePrompt frame, priority, composition", () => {
  it("always has a Frame line for fullbleed and framed", () => {
    expect(buildImagePrompt("x", null, "16:9")).toContain("Frame: horizontal 16:9, fill the whole frame.")
    expect(buildImagePrompt("x", null, "9:16", "45:64")).toContain("central 45:64 area")
  })
  it("adds composition and puts Priority before Style", () => {
    const p = buildImagePrompt("x", { masterPrompt: "m", composition: "rule of thirds" }, "9:16")
    expect(p).toContain("Composition: rule of thirds")
    expect(p.indexOf("Priority:")).toBeLessThan(p.indexOf("Style:"))
    expect(p.indexOf("Composition:")).toBeGreaterThan(p.indexOf("Style:"))
  })
})
