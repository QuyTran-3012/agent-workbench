// Prompt tạo kịch bản AI Muse. Nội dung khớp khối ```text``` trong
// docs/youtube-studio/video-script-prompt-en.md (script-prompt.test.ts kiểm tra hai bản không lệch nhau).
// Module thuần, không import server: dùng được ở cả form (client) lẫn worker.

export const SCRIPT_PROMPT_MAX_CHARS = 40_000

export const SCRIPT_PROMPT_TEMPLATE = `You are a video creator, screenwriter, and visual director. Create a complete video script in JSON using the inputs below. Keep every JSON key in English exactly as shown in OUTPUT. Write every string value in English except dialogue[].text, which is written in {{output_language}}.

INPUT
- Idea or detailed script: {{content}}
- Input type: {{input_type}} ("idea" = a short concept to develop into a story; "script" = a finished script to preserve)
- Visual style and mood: {{style_and_mood}}
- Target duration in seconds: {{target_duration}} or null
- Aspect ratio: {{aspect_ratio}}
- Output language for values: {{output_language}}
- Selected characters (slug, name, description): {{selected_characters}}
- Selected setting (slug, name, description): {{selected_setting}} or null

CREATIVE REQUIREMENTS
1. For an idea, develop the story yourself with its own hook and ending: scene c01 opens with a striking visual hook relevant to the story, the middle builds progression, and the last scene resolves it with a clear ending. For a detailed script, keep the user's content, order, language, and speaker names exactly. Do not add a hook, an ending, or lines that change the script. If the script is longer than fits one scene, split it across more scenes instead of cutting or rewording any line.
2. Keep each character's identity fixed in every scene: face, build, hair, clothing, props, and animation style stay exactly as in the selected character description. Acting is allowed and encouraged: expressions, gestures, posture, and movement may change as the story needs, but never the identity. Keep setting, lighting, and direction of movement consistent too.
3. In "characters", use only the slugs of selected characters who appear in that scene. In "setting", use the selected setting's slug whenever the scene takes place there. Use null only when the scene takes place elsewhere. Never invent a slug.
4. Each clip is one continuous shot, so give each scene exactly one main action and exactly one camera setup (one shot size and one camera movement, or a static camera). Do not pack several actions, cuts, or camera changes into one scene. Make "action" visual and specific: observable action, expression, composition, and lighting, sized to fit the scene's duration. Add a brief sound effect or music cue only when it matters.
5. Choose how each scene starts: "continue" picks up from the previous scene's "continuity", preserving positions, props and lighting; "cut" starts a new shot or location with a fully specified opening composition. Preserve character identity and story logic in either mode. Scene c01 uses "cut" and must stand alone. Never describe a cut inside a single clip.
6. "continuity" is the end state of this scene, written as a concrete instruction for the next one: where each character stands or sits and which way they face, what they hold or wear, the prop and light state, and any information not yet revealed. Never use a generic phrase such as "continues from the previous scene." For the last scene, describe the final frame.
7. Create no more than 120 scenes, numbered c01, c02, c03, and so on. Each scene lasts exactly 5, 10 or 15 seconds. Add "transitionMode" as "continue" or "cut" for each scene after c01; c01 uses "cut". Choose by content: 5 = a quick beat with one short action and little or no dialogue, 10 = a normal scene, 15 = a long action or two dialogue lines. If a target duration is provided, keep the total within 5 seconds of it.
8. Include "dialogue" whenever the story needs spoken words. For an idea or explanatory story beat with no visible character speaking, use a dialogue line with speaker "Narrator"; Narrator is voice-only and must never be added to characters or library slugs. Allow intentional silent beats when they serve pacing, but do not leave every scene silent unless the user explicitly requests a no-dialogue video. For a finished script, preserve the supplied speech exactly and do not add narration. Use at most two lines per scene and 200 characters per line. "speaker" contains only a character name or "Narrator". Each line has "start" and "end" in seconds from the start of the scene, at most one decimal place, with 0 <= start < end <= duration and no overlap between lines. Size each line to its spoken length: allow about 0.4 seconds per word plus a short pause, and leave enough time in the scene for the action around it. Do not squeeze a long line into a short window.
9. Write the values of "title", "style", "action", "continuity", and dialogue "speaker" in English; only dialogue "text" in {{output_language}}. For finished scripts, the original speech language and speaker names take precedence: never translate or rename them. Keep scene ids, character slugs, and setting slugs exactly as specified, even if a slug contains another language.
10. Before answering, check your own JSON against the schema: every scene has id, characters, setting, action, duration, continuity, transitionMode; durations are exactly 5, 10 or 15; dialogue times fit inside the duration and do not overlap; slugs come only from the selected lists; no text appears outside the JSON.

OUTPUT
Return only one valid JSON object. Do not add Markdown, explanations, or fields outside this structure. Omit "dialogue" from scenes without speech.

{
  "title": "Short video title",
  "style": "Consistent visual style, mood, aspect ratio, lighting, and overall sound direction",
  "scenes": [
    {
      "id": "c01",
      "characters": ["selected-character-slug"],
      "setting": "selected-setting-slug",
      "action": "One specific visual action and one camera setup for this scene.",
      "duration": 10,
      "continuity": "End state of this scene that the next scene must start from.",
      "transitionMode": "continue",
      "dialogue": [
        {
          "speaker": "Character name",
          "text": "Spoken line.",
          "start": 0,
          "end": 2.2
        }
      ]
    }
  ]
}`

export const SCRIPT_PROMPT_KEYS = ["muse_script", "philosophy_system"] as const
export type ScriptPromptKey = (typeof SCRIPT_PROMPT_KEYS)[number]

/** Chỗ trống mà buildScriptPrompt điền; thiếu một cái thì prompt Muse mất dữ liệu đầu vào. */
const MUSE_REQUIRED_PLACEHOLDERS = [
  "content",
  "input_type",
  "style_and_mood",
  "target_duration",
  "aspect_ratio",
  "output_language",
  "selected_characters",
  "selected_setting",
] as const

export type ScriptPromptValidation =
  | { ok: true }
  | { ok: false; code: "EMPTY" | "TOO_LONG" | "MISSING_PLACEHOLDER"; missing?: string[] }

export function validateScriptPrompt(key: ScriptPromptKey, content: string): ScriptPromptValidation {
  if (content.trim() === "") return { ok: false, code: "EMPTY" }
  if (content.length > SCRIPT_PROMPT_MAX_CHARS) return { ok: false, code: "TOO_LONG" }
  if (key === "muse_script") {
    const missing = MUSE_REQUIRED_PLACEHOLDERS.filter((name) => !content.includes(`{{${name}}}`))
    if (missing.length > 0) return { ok: false, code: "MISSING_PLACEHOLDER", missing }
  }
  return { ok: true }
}

export type ScriptPromptLibraryItem = {
  slug: string
  name: string
  description: string
}

export type ScriptPromptInput = {
  content: string
  sourceKind: "idea" | "script"
  style: string
  /** null: để AI tự chọn thời lượng. */
  targetSeconds: number | null
  aspect: "16:9" | "9:16"
  /** Ngôn ngữ của giá trị trong JSON (khóa luôn là tiếng Anh). */
  language: "vi" | "en"
  /** Chỉ các mục đã chọn; không bao giờ truyền cả thư viện. */
  characters: ScriptPromptLibraryItem[]
  settings: ScriptPromptLibraryItem[]
}

function oneLine(s: string): string {
  return s.replace(/\s+/g, " ").trim()
}

function formatItem(item: ScriptPromptLibraryItem): string {
  return `${item.slug} | ${oneLine(item.name)} | ${oneLine(item.description)}`
}

/** Điền biến vào template trong một lượt thay thế, nên nội dung người dùng không bị mở rộng thêm lần nữa. */
export function buildScriptPrompt(input: ScriptPromptInput, template: string): string {
  const values: Record<string, string> = {
    content: input.content.trim(),
    input_type: input.sourceKind,
    style_and_mood: oneLine(input.style) || "not specified (choose a fitting cinematic style)",
    target_duration: input.targetSeconds === null ? "null" : String(input.targetSeconds),
    aspect_ratio: input.aspect,
    output_language: input.language === "vi" ? "Vietnamese" : "English",
    selected_characters:
      input.characters.length > 0
        ? input.characters.map(formatItem).join("; ")
        : "none (do not use any character slug)",
    selected_setting:
      input.settings.length > 0 ? input.settings.map(formatItem).join("; ") : "null",
  }

  // " or null" chỉ là chú thích kiểu dữ liệu trong template; giá trị đã tự mang "null" khi thiếu.
  return template.replace(
    /\{\{(\w+)\}\}( or null)?/g,
    (_m, key: string) => values[key] ?? ""
  )
}
