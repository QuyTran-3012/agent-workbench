import { describe, expect, it } from "vitest"
import { isImageStale } from "./image-stale"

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
})
