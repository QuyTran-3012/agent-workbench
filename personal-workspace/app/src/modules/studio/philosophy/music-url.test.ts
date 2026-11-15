import { describe, expect, it } from "vitest"

import { safePixabayMusicUrl } from "./script-schema"

describe("safePixabayMusicUrl", () => {
  it("giữ link bài Pixabay và bỏ query theo dõi", () => {
    expect(safePixabayMusicUrl("https://pixabay.com/music/modern-classical-memories-358401/?utm_source=chatgpt.com")).toBe(
      "https://pixabay.com/music/modern-classical-memories-358401/"
    )
  })
  it("bỏ link ngoài Pixabay, http, trang tìm kiếm hoặc rác", () => {
    for (const u of ["https://evil.test/music/a-1/", "http://pixabay.com/music/a-1/", "https://pixabay.com/music/search/x/", "javascript:alert(1)", "", undefined]) {
      expect(safePixabayMusicUrl(u)).toBeUndefined()
    }
  })
})
