import { describe, expect, it } from "vitest"
import { imagePromptsForScenes, isImageStale } from "./image-stale"
import { buildImagePrompt, frameRatio } from "./image-prompt"

const base = { imageAssetId: "a", imageStyleKey: "S01", styleId: null }

describe("isImageStale", () => {
  it("cũ khi style hiện tại khác style lúc tạo", () => {
    expect(isImageStale(base, "S02")).toBe(true)
    expect(isImageStale({ ...base, styleId: "S03" }, "S01")).toBe(true)
  })
  it("không cũ khi cùng style", () => {
    expect(isImageStale(base, "S01")).toBe(false)
    expect(isImageStale({ ...base, imageStyleKey: "" }, null)).toBe(false)
  })
  it("ảnh tải lên hoặc chưa có ảnh không bao giờ cũ", () => {
    expect(isImageStale({ ...base, imageStyleKey: null }, "S02")).toBe(false)
    expect(isImageStale({ ...base, imageAssetId: null }, "S02")).toBe(false)
  })
  it("nhận diện visual, preset cùng ID, bố cục hoặc tỷ lệ đã đổi qua prompt", () => {
    const recorded = { ...base, imagePrompt: "old visual\n\nStyle: ink" }
    expect(isImageStale(recorded, "S01", "new visual\n\nStyle: ink")).toBe(true)
    expect(isImageStale(recorded, "S01", "old visual Style: oil")).toBe(true)
    expect(isImageStale(recorded, "S01", "old visual  Style: ink")).toBe(false)
    expect(isImageStale({ ...recorded, imageStyleKey: null }, "S01", "different")).toBe(false)
    expect(isImageStale({ ...base, imagePrompt: null }, "S01", "unknown original")).toBe(false)
  })
  it("resolve cùng builder và phát hiện thay preset giữ nguyên ID, tỷ lệ hoặc layout", async () => {
    const style = { id: "S01", masterPrompt: "ink", composition: "subtitle safe area", lighting: "soft", negativePrompt: null }
    const video = { styleId: "S01", aspect: "9:16", layout: "fullbleed" }
    const imagePrompt = buildImagePrompt("cup", style, "9:16", frameRatio(video.layout, "9:16"))
    const scene = { ...base, id: "s", visual: "cup", imagePrompt }
    const db = (masterPrompt = "ink") => ({ studioStylePreset: { findMany: async () => [{ ...style, masterPrompt }] } }) as never
    const current = await imagePromptsForScenes(db(), video, [scene])
    expect(isImageStale(scene, "S01", current.get("s"))).toBe(false)
    for (const [database, config] of [[db("oil"), video], [db(), { ...video, aspect: "16:9" }], [db(), { ...video, layout: "framed" }]] as const) {
      const expected = await imagePromptsForScenes(database, config, [scene])
      expect(isImageStale(scene, "S01", expected.get("s"))).toBe(true)
    }
  })
})
