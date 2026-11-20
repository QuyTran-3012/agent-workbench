import type { MediaKind } from "./types";

export const LIMITS = {
  comment: { image: 5, video: 1 },
  post: { image: 10, video: 2 },
} as const;

export function countMedia(kinds: MediaKind[]): { image: number; video: number } {
  let image = 0;
  let video = 0;
  for (const k of kinds) {
    if (k === "image") {
      image++;
    } else if (k === "video") {
      video++;
    }
  }
  return { image, video };
}

export function checkMediaLimit(
  scope: "comment" | "post",
  kinds: MediaKind[]
): { ok: true } | { ok: false; message: string } {
  const { image, video } = countMedia(kinds);
  const limits = LIMITS[scope];
  const scopeName = scope === "comment" ? "bình luận" : "bài viết";

  if (image > limits.image) {
    return {
      ok: false,
      message: `Mỗi ${scopeName} tối đa ${limits.image} ảnh.`,
    };
  }

  if (video > limits.video) {
    return {
      ok: false,
      message: `Mỗi ${scopeName} tối đa ${limits.video} video.`,
    };
  }

  return { ok: true };
}
