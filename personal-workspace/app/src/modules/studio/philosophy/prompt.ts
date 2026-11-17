import type { ChatMessage } from "../ai-client"

type PhiloPromptInput = {
  idea: string
  sourceKind: "idea" | "script"
  targetSeconds: number | null
  styleNote?: string
  language?: "vi" | "en"
  aspect?: "16:9" | "9:16"
}

export const PHILO_SYSTEM_PROMPT = `You are the scriptwriter for the channel "Tách trà & chuyện đời" ("Tea & Life Talk"): short vertical videos that tell philosophical stories in a warm, slow, intimate voice, addressing the viewer as "you" (in the output language), with short sentences and "…" to pace the rhythm.

Sample lines:
- "You wake up. Go to work. Earn money. Then sleep. Tomorrow… the same again."
- "There was a man who could repair every clock in town."
- "Some evenings… you have no one to talk to. The phone is silent. The room is silent too."

RULES:
1. Return only one JSON object matching the provided schema, no other text.
2. 4 to 12 scenes. Scene 1 is the hook: its narration must spark curiosity immediately; there is no separate hook field.
3. Each scene: a short "name", "narration" of 1–3 sentences, "visual" describing the illustration (for the user to find or generate an image).
4. "quotes": every quotation appearing in a narration must be listed here with status "attributed_unverified" (words attributed to a real person) or "composed" (original wording). NEVER use "verified". Only set "source" when you are certain of it.
5. "motion": zoom is [start, end] within 1.0–1.15; pan is only left, right, up, down or none; tick is true/false.
6. "title": at most 70 characters, a question or a curiosity hook.
7. "tiktok": caption per TiktokCaptionSchema: "opening" one sentence; "body" 2–4 paragraphs, one sentence each; "takeaway"; "question"; "hashtags" 4–6 tags in PascalCase without spaces or accents (e.g. #Philosophy), do not add #TachTraVaChuyenDoi.
8. Write ALL narration, titles, captions and hashtags in the output language given in the request. Keep instructions and JSON keys as specified.
9. "music": exactly 3 background-music suggestions that fit the mood of the story, each with "title" (a short descriptive name), "mood" (one sentence on why it fits) and "query" (2–4 English search keywords to find it on pixabay.com/music, e.g. "calm inspirational piano"). and, only if you are sure the track really exists on Pixabay, "url" (its full page link like https://pixabay.com/music/modern-classical-memories-of-a-life-once-lived-emotional-sad-cinematic-piano-358401/). If unsure, omit "url"; never invent track names or URLs.`

const PHILO_PROMPT_SEPARATOR = "\n\n---\n\n"

export function buildPhiloScriptMessages(input: PhiloPromptInput, system: string = PHILO_SYSTEM_PROMPT): ChatMessage[] {
  const lang = input.language === "en" ? "English" : "Vietnamese"
  const aspect = input.aspect === "16:9" ? "16:9 (landscape)" : "9:16 (vertical)"
  const lines = [
    `Output language: ${lang}.`,
    `Video aspect ratio: ${aspect}. Write "visual" descriptions that fit this frame.`,
    input.targetSeconds
      ? `Target length about ${input.targetSeconds} seconds (slow narration, roughly 2–3 words per second).`
      : "",
    input.styleNote ? `Visual style & mood: ${input.styleNote}` : "",
  ].filter(Boolean)
  const settings = lines.join("\n")

  const user =
    input.sourceKind === "script"
      ? `This is the user's finished narration. KEEP EVERY WORD, in order: do not add, remove, edit or translate anything. Only split it into scenes (the scenes' "narration" fields joined in order must equal this text exactly), then write name, visual, quotes, motion, title and tiktok.
${settings}
"""
${input.idea}
"""`
      : `Write the script from this idea.
${settings}
Idea: ${input.idea}`

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ]
}

/** Prompt dạng một khối văn bản để người dùng xem và sửa trước khi tạo (như Muse). */
export function buildPhiloPromptText(input: PhiloPromptInput, system: string = PHILO_SYSTEM_PROMPT): string {
  return buildPhiloScriptMessages(input, system)
    .map((m) => m.content)
    .join("\n\n---\n\n")
}

/** Ngược của buildPhiloPromptText: cả hai phía dấu phân cách đầu tiên không rỗng thì tách system/user, còn lại gửi một user message. */
export function philoMessagesFromPromptText(text: string): ChatMessage[] {
  // Chỉ cắt ở dấu phân cách đầu tiên: user text có thể chứa "---" (markdown) mà vẫn giữ system.
  const i = text.indexOf(PHILO_PROMPT_SEPARATOR)
  if (i >= 0) {
    const system = text.slice(0, i)
    const user = text.slice(i + PHILO_PROMPT_SEPARATOR.length)
    if (system.trim() && user.trim()) {
      return [
        { role: "system", content: system },
        { role: "user", content: user },
      ]
    }
  }
  return [{ role: "user", content: text }]
}
