import { describe, expect, it } from "vitest";
import { checkMediaLimit, countMedia, LIMITS } from "./media-limits";
import type { MediaKind } from "./types";

describe("media-limits", () => {
  it("exposes the expected LIMITS constants", () => {
    expect(LIMITS).toEqual({
      comment: { image: 5, video: 1 },
      post: { image: 10, video: 2 },
    });
  });

  it("counts images and videos correctly", () => {
    const kinds: MediaKind[] = ["image", "video", "image", "image"];
    expect(countMedia(kinds)).toEqual({ image: 3, video: 1 });
    expect(countMedia([])).toEqual({ image: 0, video: 0 });
  });

  describe("checkMediaLimit - comment scope", () => {
    it("accepts empty media array", () => {
      expect(checkMediaLimit("comment", [])).toEqual({ ok: true });
    });

    it("accepts comment within limit (5 images + 1 video)", () => {
      const kinds: MediaKind[] = [
        "image",
        "image",
        "image",
        "image",
        "image",
        "video",
      ];
      expect(checkMediaLimit("comment", kinds)).toEqual({ ok: true });
    });

    it("rejects 6 images with a message containing '5 ảnh'", () => {
      const kinds: MediaKind[] = [
        "image",
        "image",
        "image",
        "image",
        "image",
        "image",
      ];
      const result = checkMediaLimit("comment", kinds);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toContain("5 ảnh");
      }
    });

    it("rejects 2 videos with a message containing '1 video'", () => {
      const kinds: MediaKind[] = ["video", "video"];
      const result = checkMediaLimit("comment", kinds);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toContain("1 video");
      }
    });
  });

  describe("checkMediaLimit - post scope", () => {
    it("accepts post within limit (10 images + 2 videos)", () => {
      const kinds: MediaKind[] = [
        "image",
        "image",
        "image",
        "image",
        "image",
        "image",
        "image",
        "image",
        "image",
        "image",
        "video",
        "video",
      ];
      expect(checkMediaLimit("post", kinds)).toEqual({ ok: true });
    });

    it("rejects 11 images with a message containing '10 ảnh'", () => {
      const kinds: MediaKind[] = Array.from({ length: 11 }, () => "image" as MediaKind);
      const result = checkMediaLimit("post", kinds);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toContain("10 ảnh");
      }
    });

    it("rejects 3 videos with a message containing '2 video'", () => {
      const kinds: MediaKind[] = ["video", "video", "video"];
      const result = checkMediaLimit("post", kinds);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toContain("2 video");
      }
    });
  });
});
