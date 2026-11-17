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
1. For an idea, develop a story with a clear beginning, progression, and ending. Scene c01 must open with a striking visual hook that is relevant to the story.
2. For a detailed script, preserve the user's content, order, and dialogue. Do not add a hook that changes the script.
3. Keep character design, animation style, clothing, props, positions, setting, lighting, and direction of movement consistent across scenes. Follow the selected character and setting descriptions.
4. In "characters", use only the slugs of selected characters who appear in that scene. In "setting", use the selected setting's slug whenever the scene takes place there. Use null only when the scene takes place elsewhere. Never invent a slug.
5. Make "action" visual and specific. Describe observable actions, expressions, shot size, camera movement, composition, and lighting. Fit the action into the scene's duration. Include a brief sound effect or music cue only when it matters to the scene.
6. Make "continuity" a concrete instruction for the next scene. State which character position, prop, action, visual detail, or unrevealed information must carry forward. Never use a generic phrase such as “continues from the previous scene.”
7. Create no more than 120 scenes, numbered c01, c02, c03, and so on. Each scene lasts a whole number of seconds from 8 to 15. Vary lengths to fit the content (a quick beat shorter, a longer action or line longer) instead of using one length. If a target duration is provided, keep the total within 5 seconds of it.
8. Include "dialogue" only when characters speak. Use at most two lines per scene and 200 characters per line. "speaker" must contain only the character's name. Times are measured from the start of the scene, use at most one decimal place, satisfy 0 ≤ start < end ≤ duration, and must not overlap.
9. Write the values of "title", "style", "action", "continuity", and dialogue "speaker" in English; only dialogue "text" in {{output_language}}. Keep JSON keys in English. Keep scene ids, character slugs, and setting slugs exactly as specified, even if a slug contains another language.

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
      "action": "Specific visual action and direction for this scene.",
      "duration": 10,
      "continuity": "Specific detail that must carry into the next scene.",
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
export function buildScriptPrompt(input: ScriptPromptInput, template: string = SCRIPT_PROMPT_TEMPLATE): string {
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
