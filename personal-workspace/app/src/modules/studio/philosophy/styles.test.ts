import { describe, expect, it, vi } from "vitest"
import { listStylePresets, parseStyleMetadata, type StyleView } from "./styles"

describe("parseStyleMetadata", () => {
  it("returns fallback for null, undefined, primitive, or array metadata", () => {
    expect(parseStyleMetadata(null)).toEqual({ sourceLabel: "Thư viện hiện có" })
    expect(parseStyleMetadata(undefined)).toEqual({ sourceLabel: "Thư viện hiện có" })
    expect(parseStyleMetadata("invalid-string")).toEqual({ sourceLabel: "Thư viện hiện có" })
    expect(parseStyleMetadata(12345)).toEqual({ sourceLabel: "Thư viện hiện có" })
    expect(parseStyleMetadata(true)).toEqual({ sourceLabel: "Thư viện hiện có" })
    expect(parseStyleMetadata([])).toEqual({ sourceLabel: "Thư viện hiện có" })
    expect(parseStyleMetadata([1, 2, 3])).toEqual({ sourceLabel: "Thư viện hiện có" })
  })

  it("returns fallback for empty object or metadata without source identifiers", () => {
    expect(parseStyleMetadata({})).toEqual({ sourceLabel: "Thư viện hiện có" })
    expect(
      parseStyleMetadata({
        preview_type: "cropped_contact_sheet_thumbnail",
        license_note: "AI-created preview",
      })
    ).toEqual({ sourceLabel: "Thư viện hiện có" })
  })

  it("extracts sourceId into friendly label and trims strings", () => {
    const meta = {
      sourceId: "S001",
      paletteDescription: "Warm golden daylight with soft teal bounce",
      rawSource: { id: "S001", large: "data" },
    }
    const res = parseStyleMetadata(meta)
    expect(res).toEqual({
      sourceLabel: "Thư viện nhập (S001)",
      paletteDescription: "Warm golden daylight with soft teal bounce",
    })
  })

  it("extracts sourceKey when sourceId is missing", () => {
    const meta = {
      sourceKey: "ai-video-styles-moods-presets-db",
      paletteDescription: "Moody emerald",
    }
    expect(parseStyleMetadata(meta)).toEqual({
      sourceLabel: "Thư viện nhập",
      paletteDescription: "Moody emerald",
    })
  })

  it("ignores non-string or whitespace-only paletteDescription and non-string sourceId", () => {
    const meta = {
      sourceId: 999,
      paletteDescription: "   ",
    }
    expect(parseStyleMetadata(meta)).toEqual({
      sourceLabel: "Thư viện hiện có",
    })

    const metaWithObjectPalette = {
      sourceId: "S050",
      paletteDescription: { colors: ["red"] },
    }
    expect(parseStyleMetadata(metaWithObjectPalette)).toEqual({
      sourceLabel: "Thư viện nhập (S050)",
    })
  })
})

describe("listStylePresets", () => {
  it("projects baseline and imported styles safely without leaking rawSource", async () => {
    const mockRows = [
      {
        id: "S01",
        slug: "bright-cinematic-2d",
        name: "Bright Cinematic 2D",
        category: "illustration",
        detailsStyle: "Minh họa 2D",
        suitableFor: ["Khắc kỷ", "Gia đình"],
        moodTags: ["warm", "hopeful"],
        colorPalette: ["#164A5A", "#F4A259"],
        lighting: "warm golden daylight",
        masterPrompt: "clean linework",
        negativePrompt: "watermark, logos",
        composition: "vertical 9:16",
        output: { aspect_ratio: "9:16" },
        previewImage: "/style-presets/S01.jpg",
        referenceImages: [],
        metadata: { preview_type: "contact_sheet" },
        version: 1,
        isActive: true,
      },
      {
        id: "avlib-style-s011",
        slug: "avlib-s011-bright-cinematic-2d",
        name: "Bright Cinematic 2D",
        category: "animation-2d",
        detailsStyle: "Phong cách hoạt hình 2D nhập từ thư viện",
        suitableFor: ["Hài hước", "Phiêu lưu"],
        moodTags: [],
        colorPalette: [],
        lighting: "soft studio light",
        masterPrompt: "vibrant anime style",
        negativePrompt: null,
        composition: null,
        output: { aspectRatios: ["9:16", "16:9"] },
        previewImage: "",
        referenceImages: [],
        metadata: {
          sourceKey: "ai-video-styles-moods-presets-db",
          sourceId: "S011",
          sourceGroupName: "2D Animation & Illustration",
          paletteDescription: "Vibrant yellow, sky blue, candy pink",
          rawSource: {
            id: "S011",
            name: "Bright Cinematic 2D",
            style_prompt_en: "vibrant anime style",
            massive_field: "must_not_leak_to_client",
          },
        },
        version: 1,
        isActive: true,
      },
    ]

    const db = {
      studioStylePreset: {
        findMany: vi.fn(async ({ where, orderBy }) => {
          expect(where).toEqual({ isActive: true })
          expect(orderBy).toEqual({ id: "asc" })
          return mockRows
        }),
      },
    }

    const views: StyleView[] = await listStylePresets(db as never)
    expect(views).toHaveLength(2)

    // Baseline item check
    const s1 = views[0]
    expect(s1.id).toBe("S01")
    expect(s1.name).toBe("Bright Cinematic 2D")
    expect(s1.category).toBe("illustration")
    expect(s1.palette).toEqual(["#164A5A", "#F4A259"])
    expect(s1.previewImage).toBe("/style-presets/S01.jpg")
    expect(s1.sourceLabel).toBe("Thư viện hiện có")
    expect(s1.paletteDescription).toBeUndefined()

    // Imported item check
    const s2 = views[1]
    expect(s2.id).toBe("avlib-style-s011")
    expect(s2.name).toBe("Bright Cinematic 2D") // Name unchanged
    expect(s2.category).toBe("animation-2d")
    expect(s2.palette).toEqual([])
    expect(s2.previewImage).toBe("")
    expect(s2.sourceLabel).toBe("Thư viện nhập (S011)")
    expect(s2.paletteDescription).toBe("Vibrant yellow, sky blue, candy pink")

    // Verify rawSource or internal metadata is not leaked into StyleView
    expect("rawSource" in s2).toBe(false)
    expect("metadata" in s2).toBe(false)
    expect(JSON.stringify(views)).not.toContain("massive_field")
  })

  it("handles synthetic 18 baseline + 50 imported styles with identical names", async () => {
    // 18 baseline styles
    const baseline = Array.from({ length: 18 }, (_, i) => ({
      id: `S${String(i + 1).padStart(2, "0")}`,
      name: i === 2 ? "Bright Cinematic 2D" : `Baseline Style ${i + 1}`,
      category: i < 5 ? "illustration" : i < 8 ? "photorealism" : "landscape",
      detailsStyle: `Details ${i + 1}`,
      suitableFor: ["Triết học"],
      colorPalette: ["#112233"],
      previewImage: `/previews/S${i + 1}.jpg`,
      masterPrompt: `Prompt ${i + 1}`,
      negativePrompt: null,
      lighting: null,
      composition: null,
      metadata: {},
      isActive: true,
    }))

    // 50 imported styles across 8 categories
    const categories = [
      "cinematic-film",
      "animation-2d",
      "nature-landscape",
      "surreal-artistic",
      "animation-3d",
      "digital-futuristic",
      "retro-nostalgic",
      "dark-experimental",
    ]

    const imported = Array.from({ length: 50 }, (_, i) => {
      const sourceId = `S${String(i + 1).padStart(3, "0")}`
      return {
        id: `avlib-style-${sourceId.toLowerCase()}`,
        name: i === 10 ? "Bright Cinematic 2D" : `Imported Style ${i + 1}`,
        category: categories[i % categories.length],
        detailsStyle: `Imported details ${i + 1}`,
        suitableFor: ["Điện ảnh"],
        colorPalette: [],
        previewImage: "",
        masterPrompt: `Imported master prompt ${i + 1}`,
        negativePrompt: "ugly",
        lighting: "cinematic light",
        composition: null,
        metadata: {
          sourceKey: "ai-video-styles-moods-presets-db",
          sourceId,
          paletteDescription: `Palette description for ${sourceId}`,
          rawSource: { id: sourceId, name: `Imported Style ${i + 1}` },
        },
        isActive: true,
      }
    })

    const db = {
      studioStylePreset: {
        findMany: vi.fn(async () => [...baseline, ...imported]),
      },
    }

    const views = await listStylePresets(db as never)
    expect(views).toHaveLength(68)

    // IDs are preserved and unique
    const ids = views.map((v) => v.id)
    expect(new Set(ids).size).toBe(68)
    expect(ids.slice(0, 18)).toEqual(baseline.map((b) => b.id))
    expect(ids.slice(18)).toEqual(imported.map((m) => m.id))

    // Same-name collision verification
    const sameName = views.filter((v) => v.name === "Bright Cinematic 2D")
    expect(sameName).toHaveLength(2)
    expect(sameName[0].sourceLabel).toBe("Thư viện hiện có")
    expect(sameName[1].sourceLabel).toBe("Thư viện nhập (S011)")
  })

  it("handles corrupt / malformed row fields without throwing", async () => {
    const corruptRows = [
      {
        id: "corrupt-1",
        name: "Corrupt Row",
        category: "unknown-group",
        detailsStyle: "Malformed",
        suitableFor: "not-an-array", // will be filtered by strings()
        colorPalette: 12345, // will be filtered by strings()
        previewImage: null, // becomes ""
        masterPrompt: "prompt",
        negativePrompt: undefined,
        lighting: 100,
        composition: true,
        metadata: "invalid-json-string",
        isActive: true,
      },
    ]

    const db = {
      studioStylePreset: {
        findMany: vi.fn(async () => corruptRows),
      },
    }

    const views = await listStylePresets(db as never)
    expect(views).toHaveLength(1)
    expect(views[0].suitableFor).toEqual([])
    expect(views[0].palette).toEqual([])
    expect(views[0].previewImage).toBe("")
    expect(views[0].sourceLabel).toBe("Thư viện hiện có")
    expect(views[0].paletteDescription).toBeUndefined()
  })
})
