import { z } from "zod";

export const PAN_VALUES = ["left", "right", "up", "down", "none"] as const;

const zoomValue = z.number().min(1.0).max(1.15);

export const PhiloMotionSchema = z.object({
  zoom: z.tuple([zoomValue, zoomValue]),
  pan: z.enum(PAN_VALUES),
  tick: z.boolean(),
});

export const AiQuoteSchema = z.object({
  text: z.string().min(1),
  status: z.enum(["composed", "attributed_unverified"]),
  source: z.string().optional(),
});

export const StoredQuoteSchema = z
  .object({
    text: z.string().min(1),
    status: z.enum(["composed", "attributed_unverified", "verified"]),
    source: z.string().optional(),
  })
  .superRefine((q, ctx) => {
    if (q.status === "verified" && !q.source?.trim()) {
      ctx.addIssue({ code: "custom", path: ["source"], message: "verified quote needs a source" });
    }
  });

export const AiPhiloSceneSchema = z.object({
  name: z.string(),
  narration: z.string(),
  visual: z.string(),
  quotes: z.array(AiQuoteSchema),
  motion: PhiloMotionSchema,
});

export const TiktokCaptionSchema = z.object({
  opening: z.string(),
  body: z.array(z.string()).min(2).max(4),
  takeaway: z.string(),
  question: z.string(),
  hashtags: z
    .array(z.string().regex(/^#(?:[A-Z][a-z0-9]*)+$/))
    .min(4)
    .max(6),
});

/** Gợi ý nhạc nền: AI không biết link bài cụ thể, nên chỉ đưa từ khóa để tìm trên Pixabay. */
export const MusicOptionSchema = z.object({
  title: z.string().min(1).max(80),
  mood: z.string().min(1).max(200),
  query: z.string().min(1).max(60),
  // Link bài AI nhớ được; chưa kiểm chứng, nên job lưu qua safePixabayMusicUrl.
  url: z.string().max(300).optional(),
});

export const AiPhiloScriptSchema = z.object({
  title: z.string().max(70),
  scenes: z.array(AiPhiloSceneSchema).min(4).max(12),
  tiktok: TiktokCaptionSchema,
  music: z.array(MusicOptionSchema).max(3).optional(),
});

/** Gợi ý mặc định cho video tạo trước khi có tính năng nhạc (AI chưa trả "music"). */
export const DEFAULT_MUSIC_OPTIONS: MusicOption[] = [
  { title: "Piano truyền cảm hứng", mood: "Nhẹ, ấm, hợp giọng kể chậm.", query: "calm inspirational piano" },
  { title: "Ambient trầm lắng", mood: "Nền mỏng, gợi suy tư.", query: "ambient reflective" },
  { title: "Hiện đại cổ điển", mood: "Dàn dây và piano, cảm xúc sâu.", query: "modern classical emotional" },
];

/** Chỉ nhận trang bài của pixabay.com/music; link khác hoặc sai dạng trả undefined. */
export function safePixabayMusicUrl(u: string | undefined): string | undefined {
  try {
    const x = new URL(u ?? "");
    return x.protocol === "https:" && x.hostname === "pixabay.com" && /^\/music\/[a-z0-9-]+\/?$/.test(x.pathname) ? `https://pixabay.com${x.pathname}` : undefined;
  } catch {
    return undefined;
  }
}

export function pixabayMusicUrl(query: string): string {
  return `https://pixabay.com/music/search/${encodeURIComponent(query.trim())}/`;
}

export type PhiloMotion = z.infer<typeof PhiloMotionSchema>;
export type AiQuote = z.infer<typeof AiQuoteSchema>;
export type StoredQuote = z.infer<typeof StoredQuoteSchema>;
export type AiPhiloScene = z.infer<typeof AiPhiloSceneSchema>;
export type TiktokCaption = z.infer<typeof TiktokCaptionSchema>;
export type AiPhiloScript = z.infer<typeof AiPhiloScriptSchema>;
export type MusicOption = { title: string; mood: string; query: string; url?: string };
export type PhiloMeta = {
  title: string
  tiktok: TiktokCaption
  music?: MusicOption[]
  rawOutput?: string
  visualMoodId?: string
  visualPresetId?: string
};

/** Bỏ thẻ [...] và mọi khoảng trắng để so khớp trích dẫn với lời đọc. */
export function normalizeForMatch(text: string): string {
  return text.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, "");
}

export function missingQuotes(narration: string, quotes: { text: string }[]): string[] {
  const haystack = normalizeForMatch(narration);
  return quotes.filter((q) => !haystack.includes(normalizeForMatch(q.text))).map((q) => q.text);
}
