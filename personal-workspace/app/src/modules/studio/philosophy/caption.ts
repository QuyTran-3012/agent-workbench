import type { TiktokCaption } from "./script-schema";

export const CHANNEL_HASHTAG = "#TachTraVaChuyenDoi";
export const COMPOSED_NOTICE = "Lời kể là sáng tác, không phải trích dẫn nguyên văn.";
export const COMPOSED_NOTICE_EN = "The narration is original writing, not a verbatim quote.";

export function buildTiktokCaption(t: TiktokCaption, opts: { hasUnverifiedQuote: boolean; language?: "vi" | "en" }): string {
  const tags = [CHANNEL_HASHTAG, ...t.hashtags.filter((h) => h !== CHANNEL_HASHTAG)].join(" ");
  return [
    `🍵 ${t.opening}`,
    ...t.body,
    `🌿 ${t.takeaway}`,
    `💬 ${t.question}`,
    ...(opts.hasUnverifiedQuote ? [opts.language === "en" ? COMPOSED_NOTICE_EN : COMPOSED_NOTICE] : []),
    tags,
  ].join("\n\n");
}
