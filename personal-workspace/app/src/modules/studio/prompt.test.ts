import { describe, expect, it } from "vitest";
import { buildScenePrompt } from "./prompt";

describe("prompt: buildScenePrompt", () => {
  it("matches lab selftest behavior without dialogue", () => {
    const prompt = buildScenePrompt({
      action: "Cô gái vẫy tay.",
      characters: [{ description: "Cô gái trẻ tóc dài" }],
      setting: { description: "phòng ngủ hiện đại" },
      dialogue: [],
      language: "vi",
      style: "dọc 9:16",
      aspect: "9:16",
    });

    expect(prompt.startsWith("Cô gái vẫy tay. Nhân vật: ")).toBe(true);
    expect(prompt).toContain("Bối cảnh: phòng ngủ hiện đại.");
    expect(prompt).toContain("Phong cách: dọc 9:16.");
    expect(prompt).toContain("Khung hình dọc 9:16.");
    expect(prompt.endsWith("không tạo ảnh tĩnh.")).toBe(true);
    expect(prompt).not.toContain("..");
    expect(prompt).not.toContain("Lời thoại");

    // Aspect comes immediately before the final requirement
    expect(
      prompt.includes(
        "Khung hình dọc 9:16. Yêu cầu: tạo VIDEO 10 giây có chuyển động và tiếng, không tạo ảnh tĩnh.",
      ),
    ).toBe(true);
  });

  it("handles English dialogue matching lab selftest", () => {
    const prompt = buildScenePrompt({
      action: "Cô gái vẫy tay.",
      characters: [{ description: "Cô gái trẻ tóc dài" }],
      setting: { description: "phòng ngủ hiện đại" },
      dialogue: [{ speaker: "Cô gái", text: "Hi there!", start: 0, end: 2 }],
      language: "en",
      style: "dọc 9:16",
      aspect: "9:16",
    });

    expect(prompt).toContain(
      'Lời thoại bằng tiếng Anh, nói rõ ràng: Cô gái nói "Hi there!".',
    );
    expect(prompt).not.toContain("Chào nhé");
    expect(prompt).not.toContain("..");
  });

  it("handles Vietnamese dialogue with multiple speakers", () => {
    const prompt = buildScenePrompt({
      action: "Hai người trò chuyện trong quán cà phê",
      characters: [
        { description: "chàng trai đeo kính" },
        { description: "cô gái mặc áo xanh" },
      ],
      setting: { description: "quán cà phê ven đường" },
      dialogue: [
        { speaker: "Chàng trai", text: "Hôm nay trời đẹp quá!", start: 0, end: 3 },
        { speaker: "Cô gái", text: "Đúng vậy anh.", start: 3, end: 5.5 },
      ],
      language: "vi",
      style: "điện ảnh ấm áp",
      aspect: "16:9",
    });

    expect(prompt.startsWith("Hai người trò chuyện trong quán cà phê. ")).toBe(true);
    expect(prompt).toContain("Nhân vật: chàng trai đeo kính.");
    expect(prompt).toContain("Nhân vật: cô gái mặc áo xanh.");
    expect(prompt).toContain("Bối cảnh: quán cà phê ven đường.");
    expect(prompt).toContain(
      'Lời thoại bằng tiếng Việt, nói rõ ràng: Chàng trai nói "Hôm nay trời đẹp quá!"; Cô gái nói "Đúng vậy anh.".',
    );
    expect(prompt).toContain("Phong cách: điện ảnh ấm áp.");
    expect(prompt).toContain("Khung hình ngang 16:9.");
    expect(prompt).toContain(
      "Khung hình ngang 16:9. Yêu cầu: tạo VIDEO 10 giây có chuyển động và tiếng, không tạo ảnh tĩnh.",
    );
    expect(prompt.endsWith("không tạo ảnh tĩnh.")).toBe(true);
    expect(prompt).not.toContain("..");
  });

  it("omits setting and style when null or empty", () => {
    const prompt = buildScenePrompt({
      action: "Mèo con chạy nhảy trên thảm",
      characters: [{ description: "mèo tam thể nhỏ" }],
      setting: null,
      dialogue: [],
      language: "vi",
      style: "   ",
      aspect: "16:9",
    });

    expect(prompt).not.toContain("Bối cảnh:");
    expect(prompt).not.toContain("Phong cách:");
    expect(prompt).toContain("Khung hình ngang 16:9.");
    expect(prompt.endsWith("không tạo ảnh tĩnh.")).toBe(true);
  });
});
