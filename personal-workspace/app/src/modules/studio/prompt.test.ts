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

    expect(prompt.startsWith("Cô gái vẫy tay. Character: ")).toBe(true);
    expect(prompt).toContain("Setting: phòng ngủ hiện đại.");
    expect(prompt).toContain("Style: dọc 9:16.");
    expect(prompt).toContain("Vertical 9:16 frame.");
    expect(prompt.endsWith("not a still image.")).toBe(true);
    expect(prompt).not.toContain("..");
    expect(prompt).not.toContain("Dialogue in");

    // Aspect comes immediately before the final requirement
    expect(
      prompt.includes(
        "Vertical 9:16 frame. Requirement: create a 10-second VIDEO with motion and sound, not a still image.",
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
      'Dialogue in English, spoken clearly: Cô gái says "Hi there!".',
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
    expect(prompt).toContain("Character: chàng trai đeo kính.");
    expect(prompt).toContain("Character: cô gái mặc áo xanh.");
    expect(prompt).toContain("Setting: quán cà phê ven đường.");
    expect(prompt).toContain(
      'Dialogue in Vietnamese, spoken clearly: Chàng trai says "Hôm nay trời đẹp quá!"; Cô gái says "Đúng vậy anh.".',
    );
    expect(prompt).toContain("Style: điện ảnh ấm áp.");
    expect(prompt).toContain("Horizontal 16:9 frame.");
    expect(prompt).toContain(
      "Horizontal 16:9 frame. Requirement: create a 10-second VIDEO with motion and sound, not a still image.",
    );
    expect(prompt.endsWith("not a still image.")).toBe(true);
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

    expect(prompt).not.toContain("Setting:");
    expect(prompt).not.toContain("Style:");
    expect(prompt).toContain("Horizontal 16:9 frame.");
    expect(prompt.endsWith("not a still image.")).toBe(true);
  });
});
