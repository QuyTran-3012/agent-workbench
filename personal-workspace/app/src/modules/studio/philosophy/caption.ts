import type { TiktokCaption } from "./script-schema";

export const CHANNEL_HASHTAG = "#TachTraVaChuyenDoi";
export const COMPOSED_NOTICE = "Lời kể là sáng tác, không phải trích dẫn nguyên văn.";

export function buildTiktokCaption(t: TiktokCaption, opts: { hasUnverifiedQuote: boolean }): string {
  const tags = [CHANNEL_HASHTAG, ...t.hashtags.filter((h) => h !== CHANNEL_HASHTAG)].join(" ");
  return [
    `🍵 ${t.opening}`,
    ...t.body,
    `🌿 ${t.takeaway}`,
    `💬 ${t.question}`,
    ...(opts.hasUnverifiedQuote ? [COMPOSED_NOTICE] : []),
    tags,
  ].join("\n\n");
}
