import { describe, expect, it } from "vitest";
import { buildScenePrompt, samePromptIgnoringContinuity } from "./prompt";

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
      'Dialogue in English, spoken clearly: Cô gái says "Hi there!" from 0s to 2s.',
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
      'Dialogue in Vietnamese, spoken clearly: Chàng trai says "Hôm nay trời đẹp quá!" from 0s to 3s; Cô gái says "Đúng vậy anh." from 3s to 5.5s.',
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

  it("handles noVoice: true by omitting dialogue and appending ambient sound note to action", () => {
    const prompt = buildScenePrompt({
      action: "Cô gái vẫy tay.",
      characters: [{ description: "Cô gái trẻ tóc dài" }],
      setting: { description: "phòng ngủ hiện đại" },
      dialogue: [{ speaker: "Cô gái", text: "Chào buổi sáng!", start: 0, end: 2 }],
      language: "vi",
      style: "dọc 9:16",
      aspect: "9:16",
      noVoice: true,
    });

    expect(prompt).toContain(
      "Cô gái vẫy tay. No narration or spoken voice; keep only natural ambient sound that fits the scene."
    );
    expect(prompt).not.toContain("Dialogue in");
    expect(prompt).not.toContain("Chào buổi sáng");
    expect(prompt).toContain("Setting: phòng ngủ hiện đại.");
    expect(prompt).toContain("Style: dọc 9:16.");
    expect(prompt).toContain("Vertical 9:16 frame.");
  });

  it("handles noVoice: true with empty initial action", () => {
    const prompt = buildScenePrompt({
      action: "",
      characters: [{ description: "Cô gái trẻ tóc dài" }],
      setting: null,
      dialogue: [{ speaker: "Cô gái", text: "Alo", start: 0, end: 1 }],
      language: "vi",
      style: "phim hoạt hình",
      aspect: "16:9",
      noVoice: true,
    });

    expect(
      prompt.startsWith(
        "No narration or spoken voice; keep only natural ambient sound that fits the scene. Character: "
      )
    ).toBe(true);
    expect(prompt).not.toContain("Dialogue in");
  });

  it("ensures samePromptIgnoringContinuity works with noVoice: true", () => {
    const prompt1 = buildScenePrompt({
      action: "Chạy bộ trên bãi biển",
      characters: [{ description: "vận động viên" }],
      setting: { description: "bờ biển buổi sáng" },
      dialogue: [{ speaker: "Nam", text: "Cố lên nào!", start: 0, end: 2 }],
      language: "vi",
      style: "thực tế",
      aspect: "16:9",
      previousContinuity: "duy trì hướng chạy từ trái sang phải",
      noVoice: true,
    });

    const prompt2 = buildScenePrompt({
      action: "Chạy bộ trên bãi biển",
      characters: [{ description: "vận động viên" }],
      setting: { description: "bờ biển buổi sáng" },
      dialogue: [{ speaker: "Nam", text: "Cố lên nào!", start: 0, end: 2 }],
      language: "vi",
      style: "thực tế",
      aspect: "16:9",
      previousContinuity: "khác biệt về continuity cảnh trước",
      noVoice: true,
    });

    expect(samePromptIgnoringContinuity(prompt1, prompt2)).toBe(true);
  });
});

describe("prompt: dialogue timing and end state", () => {
  const base = {
    action: "Cô gái vẫy tay.",
    characters: [{ description: "Cô gái trẻ" }],
    setting: { description: "phòng ngủ" },
    dialogue: [],
    language: "vi" as const,
    style: "dọc",
    aspect: "9:16" as const,
  };
  it("ghi mốc start/end cho từng câu thoại", () => {
    expect(
      buildScenePrompt({ ...base, dialogue: [{ speaker: "Mai", text: "Xin chào", start: 0, end: 2.5 }] }),
    ).toContain('Mai says "Xin chào" from 0s to 2.5s');
  });
  it("noVoice không còn ví dụ tiếng sóng", () => {
    const p = buildScenePrompt({ ...base, noVoice: true });
    expect(p).toContain("keep only natural ambient sound that fits the scene");
    expect(p).not.toContain("waves");
  });
  it("continuity của cảnh là trạng thái cuối, đứng sau thoại", () => {
    const p = buildScenePrompt({ ...base, continuity: "cốc đặt trên bàn" });
    expect(p).toContain("End state of this scene: cốc đặt trên bàn.");
  });
  it("bỏ continuity cảnh trước kể cả khi có '. ' bên trong", () => {
    const a = buildScenePrompt({ ...base, previousContinuity: "Tay phải cầm cốc. Áo đỏ", continuity: "x" });
    const b = buildScenePrompt({ ...base, previousContinuity: "Khác hẳn", continuity: "x" });
    expect(samePromptIgnoringContinuity(a, b)).toBe(true);
  });
  it("đổi trạng thái cuối là prompt khác", () => {
    expect(
      samePromptIgnoringContinuity(
        buildScenePrompt({ ...base, continuity: "a" }),
        buildScenePrompt({ ...base, continuity: "b" }),
      ),
    ).toBe(false);
  });
  it("cut giữ nhận diện nhưng bỏ continuity đầu vào; thay transition làm clip cũ", () => {
    const cut = buildScenePrompt({ ...base, transitionMode: "cut", previousContinuity: "old frame", continuity: "new end" });
    expect(cut).toContain("Transition: cut");
    expect(cut).toContain("Character: Cô gái trẻ");
    expect(cut).toContain("End state of this scene: new end");
    expect(cut).not.toContain("old frame");
    expect(samePromptIgnoringContinuity(cut, buildScenePrompt({ ...base, continuity: "new end" }))).toBe(false);
  });
  it("sửa mốc thoại làm clip cũ ngay cả khi bỏ continuity đầu vào", () => {
    const dialogue = [{ speaker: "Mai", text: "Xin chào", start: 0, end: 2 }];
    const a = buildScenePrompt({ ...base, dialogue, previousContinuity: "A. B. C" });
    const b = buildScenePrompt({ ...base, dialogue: [{ ...dialogue[0], end: 3 }], previousContinuity: "D" });
    expect(samePromptIgnoringContinuity(a, b)).toBe(false);
  });
});
