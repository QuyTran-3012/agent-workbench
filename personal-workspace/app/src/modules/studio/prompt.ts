import type { DialogueLine } from "./script-schema";

export interface BuildScenePromptInput {
  action: string;
  characters: Array<{ description: string }>;
  setting: { description: string } | null;
  dialogue: DialogueLine[];
  language: "vi" | "en";
  style: string;
  aspect: "16:9" | "9:16";
  duration?: number;
  /** continuity của cảnh liền trước (dặn cảnh này phải giữ gì). */
  previousContinuity?: string | null;
  /** Bật tùy chọn không tiếng nói: bỏ toàn bộ dialogue, thêm câu ambient sound vào action. */
  noVoice?: boolean;
  /** continuity của chính cảnh này = trạng thái cuối cảnh. */
  continuity?: string | null;
  transitionMode?: string;
}

function cleanText(s: string): string {
  return s.replace(/\s+/g, " ").trim().replace(/\.+$/, "").trim();
}

function cleanWhitespace(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

export function buildScenePrompt(input: BuildScenePromptInput): string {
  const parts: string[] = [];

  // 1. Action
  const noVoiceSentence =
    "No narration or spoken voice; keep only natural ambient sound that fits the scene";
  let action = cleanText(input.action);
  if (input.noVoice) {
    action =
      action.length > 0 ? `${action}. ${noVoiceSentence}` : noVoiceSentence;
  }
  if (action.length > 0) {
    parts.push(action);
  }

  // 2. Characters (each character is a separate part)
  for (const char of input.characters) {
    const desc = cleanText(char.description);
    if (desc.length > 0) {
      parts.push(`Character: ${desc}`);
    }
  }

  // 3. Setting
  if (input.setting) {
    const settingDesc = cleanText(input.setting.description);
    if (settingDesc.length > 0) {
      parts.push(`Setting: ${settingDesc}`);
    }
  }

  // 3b. Continuity from the previous scene
  const continuity = cleanText(input.previousContinuity ?? "");
  if (input.transitionMode === "cut") {
    parts.push("Transition: cut to a new shot; preserve character identity and setting references, without copying the previous frame's composition or lighting");
  }
  if (input.transitionMode !== "cut" && continuity.length > 0) {
    parts.push("Continuity from previous scene: " + continuity);
  }

  // 4. Dialogue
  if (!input.noVoice && input.dialogue && input.dialogue.length > 0) {
    const langLabel = input.language === "en" ? "English" : "Vietnamese";
    const lines = input.dialogue.map((d) => {
      const cleanSpeaker = cleanWhitespace(d.speaker);
      const cleanLineText = cleanWhitespace(d.text);
      return `${cleanSpeaker} says "${cleanLineText}" from ${d.start}s to ${d.end}s`;
    });
    parts.push(`Dialogue in ${langLabel}, spoken clearly: ${lines.join("; ")}`);
  }

  // 4b. End state of this scene
  const endState = cleanText(input.continuity ?? "");
  if (endState.length > 0) {
    parts.push(`End state of this scene: ${endState}`);
  }

  // 5. Style
  const style = cleanText(input.style);
  if (style.length > 0) {
    parts.push(`Style: ${style}`);
  }

  // 6. Aspect (fixed copy)
  const aspectText =
    input.aspect === "9:16" ? "Vertical 9:16 frame" : "Horizontal 16:9 frame";
  parts.push(aspectText);

  // 7. Final requirement (fixed)
  const durationSec = input.duration ?? 10;
  parts.push(
    `Requirement: create a ${durationSec}-second VIDEO with motion and sound, not a still image`,
  );

  return parts.map((p) => p.replace(/\.+$/, "") + ".").join(" ");
}

/** So sánh prompt bỏ đoạn "Continuity from previous scene": sửa cảnh N không làm cảnh N+1 bị coi là cũ. */
export function samePromptIgnoringContinuity(a: string, b: string): boolean {
  const strip = (prompt: string) => prompt.replace(
    /Continuity from previous scene: [\s\S]*?(?=Dialogue in |End state of this scene: |Style: |(?:Vertical|Horizontal) \d+:\d+ frame\. Requirement: )/,
    "",
  );
  return strip(a) === strip(b);
}
