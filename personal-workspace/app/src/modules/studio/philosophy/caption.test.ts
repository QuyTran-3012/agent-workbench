import { describe, expect, it } from "vitest";
import { buildTiktokCaption, COMPOSED_NOTICE, COMPOSED_NOTICE_EN } from "./caption";

const sample = {
  opening: "Không phải mọi sự cô đơn đều đáng sợ.",
  body: [
    "Có những lúc, ở giữa hàng trăm người, ta vẫn cảm thấy lạc lõng.",
    "Nhưng cũng có những buổi chiều, chỉ một mình bên tách trà, lòng lại bình yên đến lạ.",
    "Đôi khi, chúng ta cần một khoảng lặng để lắng nghe chính mình.",
  ],
  takeaway: "Ở một mình không có nghĩa là bị bỏ lại.",
  question: "Còn bạn, bạn thích ở một mình hay sợ cảm giác cô đơn?",
  hashtags: ["#TrietLyCuocSong", "#CoDon", "#SongCham", "#ChiemNghiem", "#BaiHocCuocSong"],
};

const expected =
  "🍵 Không phải mọi sự cô đơn đều đáng sợ.\n\nCó những lúc, ở giữa hàng trăm người, ta vẫn cảm thấy lạc lõng.\n\nNhưng cũng có những buổi chiều, chỉ một mình bên tách trà, lòng lại bình yên đến lạ.\n\nĐôi khi, chúng ta cần một khoảng lặng để lắng nghe chính mình.\n\n🌿 Ở một mình không có nghĩa là bị bỏ lại.\n\n💬 Còn bạn, bạn thích ở một mình hay sợ cảm giác cô đơn?\n\n#TachTraVaChuyenDoi #TrietLyCuocSong #CoDon #SongCham #ChiemNghiem #BaiHocCuocSong";

describe("buildTiktokCaption", () => {
  it("ghép đúng khuôn", () => {
    expect(buildTiktokCaption(sample, { hasUnverifiedQuote: false })).toBe(expected);
  });

  it("chèn ghi chú ngay trước hashtag", () => {
    const out = buildTiktokCaption(sample, { hasUnverifiedQuote: true });
    const i = out.lastIndexOf("\n\n#TachTraVaChuyenDoi");
    expect(out.slice(0, i).endsWith(`\n\n${COMPOSED_NOTICE}`)).toBe(true);
    expect(out.slice(i)).toBe(`\n\n${expected.split("\n\n").pop()}`);
  });

  it("hashtag kênh chỉ xuất hiện một lần, ở đầu", () => {
    const out = buildTiktokCaption(
      { ...sample, hashtags: ["#CoDon", "#TachTraVaChuyenDoi", "#SongCham", "#ChiemNghiem"] },
      { hasUnverifiedQuote: false },
    );
    expect(out.split("#TachTraVaChuyenDoi")).toHaveLength(2);
    expect(out.endsWith("#TachTraVaChuyenDoi #CoDon #SongCham #ChiemNghiem")).toBe(true);
  });
});

describe("buildTiktokCaption language", () => {
  it("language en dùng ghi chú tiếng Anh", () => {
    const out = buildTiktokCaption(sample, { hasUnverifiedQuote: true, language: "en" });
    expect(out).toContain(COMPOSED_NOTICE_EN);
    expect(out).not.toContain(COMPOSED_NOTICE);
  });
});
