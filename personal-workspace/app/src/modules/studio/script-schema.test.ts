import { describe, expect, it } from "vitest";
import {
  CLIP_SECONDS,
  MUSE_SCENE_SECONDS,
  SCENE_SECONDS_MIN,
  SCENE_SECONDS_MAX,
  validateDialogue,
  DialogueLineSchema,
  SceneInputSchema,
  SceneInput,
  AiScriptSchema,
  AiScript,
  AiSceneSchema,
} from "./script-schema";

describe("script-schema: validateDialogue", () => {
  it("CLIP_SECONDS is 10, SCENE_SECONDS_MIN is 5, SCENE_SECONDS_MAX is 15", () => {
    expect(CLIP_SECONDS).toBe(10);
    expect(SCENE_SECONDS_MIN).toBe(5);
    expect(SCENE_SECONDS_MAX).toBe(15);
  });

  it("passes for valid contiguous dialogue lines", () => {
    const res = validateDialogue([
      { start: 0, end: 3 },
      { start: 3, end: 6 },
    ]);
    expect(res).toEqual({ ok: true });
  });

  it("passes for empty dialogue or valid single line", () => {
    expect(validateDialogue([])).toEqual({ ok: true });
    expect(validateDialogue([{ start: 1.5, end: 4.2 }])).toEqual({ ok: true });
  });

  it("rejects ORDER when start >= end (start 3, end 3)", () => {
    const res = validateDialogue([{ start: 3, end: 3 }]);
    expect(res).toEqual({ ok: false, index: 0, reason: "ORDER" });
  });

  it("rejects ORDER when start > end", () => {
    const res = validateDialogue([{ start: 5, end: 2 }]);
    expect(res).toEqual({ ok: false, index: 0, reason: "ORDER" });
  });

  it("rejects RANGE when end > 10 (e.g. end 10.5)", () => {
    const res = validateDialogue([{ start: 0, end: 10.5 }]);
    expect(res).toEqual({ ok: false, index: 0, reason: "RANGE" });
  });

  it("rejects RANGE when start < 0", () => {
    const res = validateDialogue([{ start: -0.5, end: 5 }]);
    expect(res).toEqual({ ok: false, index: 0, reason: "RANGE" });
  });

  it("rejects RANGE when timestamp has more than 1 decimal place", () => {
    const res = validateDialogue([{ start: 1.25, end: 4 }]);
    expect(res).toEqual({ ok: false, index: 0, reason: "RANGE" });
  });

  it("rejects OVERLAP when lines overlap ([0–4, 3–6])", () => {
    const res = validateDialogue([
      { start: 0, end: 4 },
      { start: 3, end: 6 },
    ]);
    expect(res).toEqual({ ok: false, index: 1, reason: "OVERLAP" });
  });

  it("rejects OVERLAP even if input array is not sorted by start", () => {
    const res = validateDialogue([
      { start: 3, end: 6 },
      { start: 0, end: 4 },
    ]);
    // Sorted order: [0-4] (orig idx 1), [3-6] (orig idx 0)
    // Overlapping line is [3-6], which has orig idx 0
    expect(res).toEqual({ ok: false, index: 0, reason: "OVERLAP" });
  });
});

describe("script-schema: DialogueLineSchema and SceneInputSchema", () => {
  it("validates a single dialogue line", () => {
    const parsed = DialogueLineSchema.safeParse({
      speaker: "Cô gái",
      text: "Chào bạn!",
      start: 0,
      end: 2.5,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects dialogue line with empty speaker or text", () => {
    expect(
      DialogueLineSchema.safeParse({
        speaker: "",
        text: "Chào",
        start: 0,
        end: 2,
      }).success,
    ).toBe(false);

    expect(
      DialogueLineSchema.safeParse({
        speaker: "Cô gái",
        text: "   ",
        start: 0,
        end: 2,
      }).success,
    ).toBe(false);
  });

  it("validates a correct SceneInput", () => {
    const parsed = SceneInputSchema.safeParse({
      action: "Cô gái vẫy tay",
      characterIds: ["char-1", "char-2"],
      settingId: "set-1",
      dialogue: [
        { speaker: "Cô gái", text: "Xin chào", start: 0, end: 3 },
        { speaker: "Chàng trai", text: "Chào em", start: 3, end: 5.5 },
      ],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.action).toBe("Cô gái vẫy tay");
      expect(parsed.data.characterIds).toHaveLength(2);
    }
  });

  it("exports SceneInput alias matching SceneInputSchema", () => {
    expect(SceneInput).toBe(SceneInputSchema);
  });

  it("rejects SceneInput with more than 2 dialogue lines", () => {
    const parsed = SceneInputSchema.safeParse({
      action: "Nhiều người nói",
      characterIds: [],
      settingId: null,
      dialogue: [
        { speaker: "A", text: "1", start: 0, end: 1 },
        { speaker: "B", text: "2", start: 1, end: 2 },
        { speaker: "C", text: "3", start: 2, end: 3 },
      ],
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects SceneInput with overlapping dialogue via superRefine", () => {
    const parsed = SceneInputSchema.safeParse({
      action: "Hai người cãi nhau",
      characterIds: [],
      settingId: null,
      dialogue: [
        { speaker: "A", text: "1", start: 0, end: 4 },
        { speaker: "B", text: "2", start: 3, end: 6 },
      ],
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      expect(issue.path).toEqual(["dialogue", 1]);
      expect(issue.message).toBe("OVERLAP");
    }
  });
});

describe("script-schema: AiScriptSchema", () => {
  it("validates valid AI script output", () => {
    const parsed = AiScriptSchema.safeParse({
      scenes: [
        {
          action: "Cô gái vẫy tay",
          characters: ["girl"],
          setting: "bedroom",
          dialogue: [{ speaker: "Cô gái", text: "Chào nhé!", start: 0, end: 2 }],
        },
      ],
    });
    expect(parsed.success).toBe(true);
    expect(AiScript).toBe(AiScriptSchema);
  });

  it("allows setting to be null or omitted (defaults to null)", () => {
    const parsed = AiScriptSchema.safeParse({
      scenes: [
        {
          action: "Cảnh không bối cảnh",
          characters: [],
          dialogue: [],
        },
      ],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.scenes[0].setting).toBeNull();
    }
  });

  it("does NOT reject AiScript when dialogue has timing flaw (handled in Task 8)", () => {
    const parsed = AiScriptSchema.safeParse({
      scenes: [
        {
          action: "Cảnh có thoại lỗi mốc giây",
          characters: [],
          setting: null,
          dialogue: [
            { speaker: "A", text: "C1", start: 0, end: 4 },
            { speaker: "B", text: "C2", start: 3, end: 6 },
          ],
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it("AiSceneSchema allows up to 10 dialogue lines with text up to 1000 chars, rejects 11 lines", () => {
    const scene4Lines = {
      action: "Nhiều người nói",
      characters: [],
      setting: null,
      dialogue: [
        { speaker: "A", text: "1", start: 0, end: 1 },
        { speaker: "B", text: "2", start: 1, end: 2 },
        { speaker: "C", text: "3", start: 2, end: 3 },
        { speaker: "D", text: "4", start: 3, end: 4 },
      ],
    };
    expect(AiSceneSchema.safeParse(scene4Lines).success).toBe(true);

    const sceneLongLine = {
      action: "Nói câu dài",
      characters: [],
      setting: null,
      dialogue: [{ speaker: "A", text: "a".repeat(300), start: 0, end: 5 }],
    };
    expect(AiSceneSchema.safeParse(sceneLongLine).success).toBe(true);

    const scene11Lines = {
      action: "Quá nhiều câu",
      characters: [],
      setting: null,
      dialogue: Array.from({ length: 11 }, (_, i) => ({
        speaker: "A",
        text: `Câu ${i}`,
        start: i,
        end: i + 0.5,
      })),
    };
    expect(AiSceneSchema.safeParse(scene11Lines).success).toBe(false);

    const sceneInput3Lines = {
      action: "3 câu",
      characterIds: [],
      settingId: null,
      dialogue: [
        { speaker: "A", text: "1", start: 0, end: 1 },
        { speaker: "B", text: "2", start: 1, end: 2 },
        { speaker: "C", text: "3", start: 2, end: 3 },
      ],
    };
    expect(SceneInputSchema.safeParse(sceneInput3Lines).success).toBe(false);
  });

  it("validates duration as integer between 5 and 15 (inclusive)", () => {
    // Valid durations in SceneInputSchema
    for (const d of [5, 8, 10, 12, 15]) {
      expect(
        SceneInputSchema.safeParse({
          action: "Valid action",
          characterIds: [],
          settingId: null,
          dialogue: [],
          duration: d,
        }).success,
      ).toBe(true);
    }

    // Invalid durations in SceneInputSchema
    for (const d of [4, 16, 7.5, 0, -5]) {
      expect(
        SceneInputSchema.safeParse({
          action: "Invalid action",
          characterIds: [],
          settingId: null,
          dialogue: [],
          duration: d,
        }).success,
      ).toBe(false);
    }

    // Valid durations in AiSceneSchema
    for (const d of MUSE_SCENE_SECONDS) {
      expect(
        AiSceneSchema.safeParse({
          action: "Valid action",
          characters: [],
          duration: d,
        }).success,
      ).toBe(true);
    }

    // Invalid durations in AiSceneSchema
    for (const d of [4, 8, 9.9, 12, 16, -1]) {
      expect(
        AiSceneSchema.safeParse({
          action: "Invalid action",
          characters: [],
          duration: d,
        }).success,
      ).toBe(false);
    }
  });
});
