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

export const AiPhiloScriptSchema = z.object({
  title: z.string().max(70),
  scenes: z.array(AiPhiloSceneSchema).min(4).max(12),
  tiktok: TiktokCaptionSchema,
});

export type PhiloMotion = z.infer<typeof PhiloMotionSchema>;
export type AiQuote = z.infer<typeof AiQuoteSchema>;
export type StoredQuote = z.infer<typeof StoredQuoteSchema>;
export type AiPhiloScene = z.infer<typeof AiPhiloSceneSchema>;
export type TiktokCaption = z.infer<typeof TiktokCaptionSchema>;
export type AiPhiloScript = z.infer<typeof AiPhiloScriptSchema>;
export type PhiloMeta = { title: string; tiktok: TiktokCaption };

/** Bỏ thẻ [...] và mọi khoảng trắng để so khớp trích dẫn với lời đọc. */
export function normalizeForMatch(text: string): string {
  return text.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, "");
}

export function missingQuotes(narration: string, quotes: { text: string }[]): string[] {
  const haystack = normalizeForMatch(narration);
  return quotes.filter((q) => !haystack.includes(normalizeForMatch(q.text))).map((q) => q.text);
}
