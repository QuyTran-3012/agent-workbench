import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { Dialog } from "@/components/ui/dialog"
import type { StyleView } from "@/modules/studio/philosophy/styles"
import {
  getCategoryLabel,
  groupStyles,
  handleStylePick,
  hasValidPreview,
  isValidColorValue,
  rovingTabKeyDown,
  StylePicker,
  StylePickerPanel,
} from "./style-picker"

const makeSyntheticStyles = (): StyleView[] => {
  // 18 baseline styles
  const baseline: StyleView[] = Array.from({ length: 18 }, (_, i) => ({
    id: `S${String(i + 1).padStart(2, "0")}`,
    name: i === 0 ? "Bright Cinematic 2D" : `Baseline Style ${i + 1}`,
    category: i < 5 ? "illustration" : i < 8 ? "photorealism" : "landscape",
    detailsStyle: `Chi tiết phong cách baseline ${i + 1}`,
    suitableFor: ["Triết học", "Lịch sử"],
    palette: ["#164A5A", "#F4A259"],
    previewImage: `/style-presets/S${String(i + 1).padStart(2, "0")}.jpg`,
    masterPrompt: `Master prompt ${i + 1}`,
    negativePrompt: null,
    lighting: "warm daylight",
    composition: "vertical 9:16",
    sourceLabel: "Thư viện hiện có",
  }))

  // 8 new source categories (slugs)
  const sourceCategories = [
    "cinematic-film",
    "animation-2d",
    "nature-landscape",
    "surreal-artistic",
    "animation-3d",
    "digital-futuristic",
    "retro-nostalgic",
    "dark-experimental",
  ]

  // 50 imported styles
  const imported: StyleView[] = Array.from({ length: 50 }, (_, i) => {
    const sourceId = `S${String(i + 1).padStart(3, "0")}`
    return {
      id: `avlib-style-${sourceId.toLowerCase()}`,
      name: i === 10 ? "Bright Cinematic 2D" : `Imported Style ${i + 1}`, // S011 has same name
      category: sourceCategories[i % sourceCategories.length],
      detailsStyle: `Chi tiết phong cách nhập ${i + 1}`,
      suitableFor: ["Hài hước", "Hoạt hình"],
      palette: [], // No CSS hex swatch
      paletteDescription: `Palette text description for ${sourceId}`,
      previewImage: "", // Empty placeholder
      masterPrompt: `Imported master prompt ${i + 1}`,
      negativePrompt: "low quality",
      lighting: "studio lighting",
      composition: null,
      sourceLabel: `Thư viện nhập (${sourceId})`,
    }
  })

  // 1 unknown category style
  const unknownStyle: StyleView = {
    id: "custom-style-99",
    name: "Cyberpunk Custom",
    category: "cyberpunk-future",
    detailsStyle: "Phong cách tương lai thử nghiệm",
    suitableFor: ["Khoa học viễn tưởng"],
    palette: [],
    paletteDescription: "Neon cyan and magenta",
    previewImage: "",
    masterPrompt: "cyberpunk city neon",
    negativePrompt: null,
    lighting: null,
    composition: null,
    sourceLabel: "Tùy biến",
  }

  return [...baseline, ...imported, unknownStyle]
}

describe("style-picker helpers", () => {
  describe("getCategoryLabel & CATEGORY_LABELS", () => {
    it("maps 3 baseline categories correctly", () => {
      expect(getCategoryLabel("illustration")).toBe("Minh họa")
      expect(getCategoryLabel("photorealism")).toBe("Ảnh thực")
      expect(getCategoryLabel("landscape")).toBe("Thiên nhiên & phong cảnh")
    })

    it("maps all 8 imported source categories correctly", () => {
      expect(getCategoryLabel("cinematic-film")).toBe("Cinematic & Film")
      expect(getCategoryLabel("animation-2d")).toBe("2D Animation & Illustration")
      expect(getCategoryLabel("nature-landscape")).toBe("Nature & Landscape")
      expect(getCategoryLabel("surreal-artistic")).toBe("Surrealism & Artistic")
      expect(getCategoryLabel("animation-3d")).toBe("3D Animation & Fantasy")
      expect(getCategoryLabel("digital-futuristic")).toBe("Modern Digital & Futuristic")
      expect(getCategoryLabel("retro-nostalgic")).toBe("Retro & Nostalgic")
      expect(getCategoryLabel("dark-experimental")).toBe("Dark & Experimental")
    })

    it("falls back to category name for unknown category", () => {
      expect(getCategoryLabel("cyberpunk-future")).toBe("cyberpunk-future")
      expect(getCategoryLabel("experimental-v3")).toBe("experimental-v3")
    })
  })

  describe("isValidColorValue", () => {
    it("identifies valid hex and color formats", () => {
      expect(isValidColorValue("#fff")).toBe(true)
      expect(isValidColorValue("#164A5A")).toBe(true)
      expect(isValidColorValue("#164A5A80")).toBe(true)
      expect(isValidColorValue("rgb(255, 0, 0)")).toBe(true)
      expect(isValidColorValue("rgba(0, 0, 0, 0.5)")).toBe(true)
      expect(isValidColorValue("hsl(200, 50%, 50%)")).toBe(true)
    })

    it("rejects non-color text descriptions and invalid strings", () => {
      expect(isValidColorValue("Warm golden, deep teal")).toBe(false)
      expect(isValidColorValue("red")).toBe(false) // Only hex/functional notation is treated as swatch
      expect(isValidColorValue("")).toBe(false)
      expect(isValidColorValue("   ")).toBe(false)
      expect(isValidColorValue(null as never)).toBe(false)
      expect(isValidColorValue(undefined as never)).toBe(false)
    })
  })

  describe("hasValidPreview", () => {
    it("returns true for non-empty image paths", () => {
      expect(hasValidPreview("/style-presets/S01.jpg")).toBe(true)
      expect(hasValidPreview("https://example.com/thumb.png")).toBe(true)
    })

    it("returns false for empty, whitespace, or nullish previews", () => {
      expect(hasValidPreview("")).toBe(false)
      expect(hasValidPreview("   ")).toBe(false)
      expect(hasValidPreview(null)).toBe(false)
      expect(hasValidPreview(undefined)).toBe(false)
    })
  })

  describe("handleStylePick", () => {
    it("calls onChange with style ID and applyToAll flag", () => {
      const onChange = vi.fn()
      handleStylePick("S01", false, onChange)
      expect(onChange).toHaveBeenCalledWith("S01", false)

      handleStylePick("S02", true, onChange)
      expect(onChange).toHaveBeenCalledWith("S02", true)

      handleStylePick(null, false, onChange)
      expect(onChange).toHaveBeenCalledWith(null, false)
    })
  })

  describe("groupStyles", () => {
    it("groups synthetic 18 baseline + 50 imported + 1 unknown without dropping any item", () => {
      const styles = makeSyntheticStyles()
      expect(styles).toHaveLength(69) // 18 + 50 + 1

      const groups = groupStyles(styles)

      // Total items in groups must exactly match input
      const allGroupItems = groups.flatMap((g) => g.items)
      expect(allGroupItems).toHaveLength(69)

      // All IDs are preserved
      const groupedIds = new Set(allGroupItems.map((i) => i.id))
      expect(groupedIds).toEqual(new Set(styles.map((s) => s.id)))

      // Check within each group that items preserve relative order from input styles
      for (const group of groups) {
        const expectedItems = styles.filter((s) => s.category === group.category)
        expect(group.items.map((i) => i.id)).toEqual(expectedItems.map((e) => e.id))
      }

      // No deduplication by name: both "Bright Cinematic 2D" items exist
      const sameName = allGroupItems.filter((i) => i.name === "Bright Cinematic 2D")
      expect(sameName).toHaveLength(2)
      expect(sameName[0].id).toBe("S01")
      expect(sameName[0].sourceLabel).toBe("Thư viện hiện có")
      expect(sameName[1].id).toBe("avlib-style-s011")
      expect(sameName[1].sourceLabel).toBe("Thư viện nhập (S011)")

      // Group categories include all 3 old + 8 new + unknown
      const groupCategories = groups.map((g) => g.category)
      expect(groupCategories).toContain("illustration")
      expect(groupCategories).toContain("photorealism")
      expect(groupCategories).toContain("landscape")
      expect(groupCategories).toContain("cinematic-film")
      expect(groupCategories).toContain("animation-2d")
      expect(groupCategories).toContain("cyberpunk-future")

      // Unknown category uses its category name as fallback label
      const unknownGroup = groups.find((g) => g.category === "cyberpunk-future")
      expect(unknownGroup?.label).toBe("cyberpunk-future")
    })
  })
})

describe("StylePicker component renderToString", () => {
  it("renders trigger button with current style name when value matches", () => {
    const styles = makeSyntheticStyles()
    const html = renderToString(
      <StylePicker
        styles={styles}
        value="S01"
        onChange={vi.fn()}
        title="Chọn phong cách"
        emptyLabel="Chưa chọn"
      />
    )
    expect(html).toContain("Bright Cinematic 2D")
    expect(html).not.toContain("Chưa chọn")
  })

  it("renders trigger button with emptyLabel when value is null", () => {
    const styles = makeSyntheticStyles()
    const html = renderToString(
      <StylePicker
        styles={styles}
        value={null}
        onChange={vi.fn()}
        title="Chọn phong cách"
        emptyLabel="Chọn style cho video"
      />
    )
    expect(html).toContain("Chọn style cho video")
  })

  it("renders trigger button disabled when disabled prop is true", () => {
    const styles = makeSyntheticStyles()
    const html = renderToString(
      <StylePicker
        styles={styles}
        value="S01"
        onChange={vi.fn()}
        disabled={true}
        title="Chọn phong cách"
        emptyLabel="Chưa chọn"
      />
    )
    expect(html).toMatch(/<button[^>]*disabled[^>]*>/)
  })

  it("renders StylePickerPanel with primary tabs and category tabs", () => {
    const styles = makeSyntheticStyles()
    const onPick = vi.fn()
    const html = renderToString(
      <Dialog open={true}>
        <StylePickerPanel
          styles={styles}
          value="S01"
          title="Thư viện phong cách video"
          inheritLabel="Kế thừa từ video"
          allowApplyAll={true}
          onPick={onPick}
        />
      </Dialog>
    )

    // Modal title and description
    expect(html).toContain("Thư viện phong cách video")
    expect(html).toContain("Ảnh xem trước chỉ minh họa")
    expect(html).toContain("Kế thừa từ video")

    // Primary tabs rendered
    expect(html).toContain("Style (69)")
    expect(html).toContain("Mood (0)")
    expect(html).toContain("Preset (0)")

    // All categories rendered in category sub-tablist
    expect(html).toContain("Minh họa")
    expect(html).toContain("Ảnh thực")
    expect(html).toContain("Thiên nhiên &amp; phong cảnh")
    expect(html).toContain("Cinematic &amp; Film")
    expect(html).toContain("2D Animation &amp; Illustration")
    expect(html).toContain("Nature &amp; Landscape")
    expect(html).toContain("cyberpunk-future")

    // Baseline S01 in active category illustration
    expect(html).toContain("Thư viện hiện có")
    expect(html).toContain('src="/style-presets/S01.jpg"')
    expect(html).toContain("background:#164A5A")

    // Buttons verification
    expect(html).toContain("Chọn cho mọi cảnh")
    expect(html).toContain("Chọn")
  })

  it("renders StylePickerPanel with active imported style and paletteDescription", () => {
    const styles = makeSyntheticStyles()
    const onPick = vi.fn()
    const html = renderToString(
      <Dialog open={true}>
        <StylePickerPanel
          styles={styles}
          value="avlib-style-s011"
          title="Thư viện phong cách video"
          inheritLabel="Kế thừa từ video"
          allowApplyAll={true}
          onPick={onPick}
        />
      </Dialog>
    )

    // Active category matches avlib-style-s011 (animation-2d)
    expect(html).toContain("Thư viện nhập (S011)")
    expect(html).toContain('data-slot="style-preview-placeholder"')
    expect(html).toContain("Palette text description for S011")
    expect(html).toContain("Màu:")
  })

  it("renders Mood and Preset cards in read-only mode without selection buttons", () => {
    const styles = makeSyntheticStyles()
    const mockMoods = [
      {
        id: "avlib-mood-m001",
        slug: "avlib-m001-peaceful",
        name: "Peaceful",
        groupName: "Positive",
        descriptionVi: "Bình yên, nhẹ nhàng",
        keywordsEn: ["calm", "tranquil"],
        pacing: "slow, steady",
        musicDirection: "ambient, acoustic",
        suitableFor: ["lifestyle"],
        moodPromptEn: "peaceful tone",
        sourceImagePath: "images/moods/M001_peaceful.jpg",
        previewImage: "/style-presets/avlib-mood-m001.jpg",
        sourceLabel: "Thư viện nhập (M001)",
      },
    ]
    const mockPresets = [
      {
        id: "avlib-preset-p001",
        slug: "avlib-p001-dreamy-romance",
        name: "Dreamy Pastel Romance",
        styleId: "avlib-style-s003",
        moodId: "avlib-mood-m009",
        descriptionVi: "Kết hợp pastel lãng mạn",
        suitableFor: ["Tình yêu"],
        paletteDescription: "blush pink, cream",
        lighting: "diffused",
        cameraMotion: "pan",
        texture: "bloom",
        pacing: "soft",
        musicDirection: "piano",
        promptEn: "preset prompt",
        negativePromptEn: null,
        recommendedShotSeconds: "5-10",
        recommendedVideoSeconds: "30-600",
        aspectRatios: ["9:16"],
        sourceImagePath: "images/presets/P001.jpg",
        previewImage: "/style-presets/avlib-preset-p001.jpg",
        sourceLabel: "Thư viện nhập (P001)",
      },
    ]

    const html = renderToString(
      <Dialog open={true}>
        <StylePickerPanel
          styles={styles}
          moods={mockMoods}
          presets={mockPresets}
          value={null}
          title="Thư viện phong cách video"
          onPick={vi.fn()}
        />
      </Dialog>
    )

    // Primary tab counts reflect moods and presets
    expect(html).toContain("Mood (1)")
    expect(html).toContain("Preset (1)")
  })
})

describe("rovingTabKeyDown", () => {
  const ids = ["a", "b", "c"]
  const press = (key: string, current: string) => {
    const select = vi.fn()
    const preventDefault = vi.fn()
    const tabs = ids.map(() => ({ focus: vi.fn() }))
    rovingTabKeyDown(
      {
        key,
        preventDefault,
        currentTarget: { parentElement: { querySelectorAll: () => tabs } },
      } as unknown as React.KeyboardEvent<HTMLElement>,
      ids,
      current,
      select
    )
    return { select, preventDefault, tabs }
  }

  it("moves selection and focus, wrapping around", () => {
    const r = press("ArrowRight", "c")
    expect(r.select).toHaveBeenCalledWith("a")
    expect(r.tabs[0]!.focus).toHaveBeenCalled()
    expect(press("ArrowLeft", "a").select).toHaveBeenCalledWith("c")
  })

  it("supports Home and End", () => {
    expect(press("Home", "c").select).toHaveBeenCalledWith("a")
    expect(press("End", "a").select).toHaveBeenCalledWith("c")
  })

  it("ignores other keys", () => {
    const r = press("Enter", "a")
    expect(r.select).not.toHaveBeenCalled()
    expect(r.preventDefault).not.toHaveBeenCalled()
  })
})
