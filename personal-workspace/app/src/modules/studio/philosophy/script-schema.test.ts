import { describe, expect, it } from "vitest";
import {
  AiPhiloScriptSchema,
  AiQuoteSchema,
  PhiloMotionSchema,
  StoredQuoteSchema,
  TiktokCaptionSchema,
  missingQuotes,
} from "./script-schema";

const motion = { zoom: [1.0, 1.1], pan: "left", tick: true };
const scene = { name: "Mở", narration: "Xin chào.", visual: "Tách trà", quotes: [], motion };
const tiktok = {
  opening: "a",
  body: ["b", "c"],
  takeaway: "d",
  question: "e",
  hashtags: ["#CoDon", "#SongCham", "#ChiemNghiem", "#BaiHoc"],
};
const script = (n: number, title = "Tiêu đề?") => ({
  title,
  scenes: Array.from({ length: n }, () => scene),
  tiktok,
});

describe("schema kịch bản", () => {
  it("nhận kịch bản hợp lệ", () => {
    expect(AiPhiloScriptSchema.safeParse(script(4)).success).toBe(true);
    expect(AiPhiloScriptSchema.safeParse(script(12)).success).toBe(true);
  });
  it("từ chối quote AI có status verified", () => {
    expect(AiQuoteSchema.safeParse({ text: "x", status: "verified" }).success).toBe(false);
  });
  it("từ chối zoom 1.2", () => {
    expect(PhiloMotionSchema.safeParse({ ...motion, zoom: [1, 1.2] }).success).toBe(false);
  });
  it("từ chối hashtag #triết_lý", () => {
    const r = TiktokCaptionSchema.safeParse({ ...tiktok, hashtags: ["#triết_lý", "#A", "#B", "#C"] });
    expect(r.success).toBe(false);
  });
  it("từ chối 3 và 13 cảnh", () => {
    expect(AiPhiloScriptSchema.safeParse(script(3)).success).toBe(false);
    expect(AiPhiloScriptSchema.safeParse(script(13)).success).toBe(false);
  });
  it("từ chối title 71 ký tự", () => {
    expect(AiPhiloScriptSchema.safeParse(script(4, "a".repeat(71))).success).toBe(false);
    expect(AiPhiloScriptSchema.safeParse(script(4, "a".repeat(70))).success).toBe(true);
  });
  it("StoredQuote verified cần source", () => {
    expect(StoredQuoteSchema.safeParse({ text: "x", status: "verified" }).success).toBe(false);
    expect(StoredQuoteSchema.safeParse({ text: "x", status: "verified", source: "s" }).success).toBe(true);
  });
});

describe("missingQuotes", () => {
  it("khớp bất kể khoảng trắng", () => {
    expect(
      missingQuotes('Người xưa nói: "Uống trà là để dừng lại."', [{ text: "Uống trà là để  dừng lại." }]),
    ).toEqual([]);
  });
  it("bỏ thẻ [...] khi so", () => {
    expect(missingQuotes("Uống [pause] trà", [{ text: "Uống trà" }])).toEqual([]);
  });
  it("trả về câu không có trong lời đọc", () => {
    expect(missingQuotes("Xin chào", [{ text: "Tạm biệt" }])).toEqual(["Tạm biệt"]);
  });
});

describe("pixabayMusicUrl", () => {
  it("mã hóa từ khóa thành đường dẫn tìm kiếm Pixabay Music", async () => {
    const { pixabayMusicUrl } = await import("./script-schema")
    expect(pixabayMusicUrl(" calm piano & hope ")).toBe("https://pixabay.com/music/search/calm%20piano%20%26%20hope/")
  })
})
