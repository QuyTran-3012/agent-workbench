import type { DialogueLine } from "./script-schema";

export interface BuildScenePromptInput {
  action: string;
  characters: Array<{ description: string }>;
  setting: { description: string } | null;
  dialogue: DialogueLine[];
  language: "vi" | "en";
  style: string;
  aspect: "16:9" | "9:16";
  duration?: 5 | 10 | 15;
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
  const action = cleanText(input.action);
  if (action.length > 0) {
    parts.push(action);
  }

  // 2. Characters (each character is a separate part)
  for (const char of input.characters) {
    const desc = cleanText(char.description);
    if (desc.length > 0) {
      parts.push(`Nhân vật: ${desc}`);
    }
  }

  // 3. Setting
  if (input.setting) {
    const settingDesc = cleanText(input.setting.description);
    if (settingDesc.length > 0) {
      parts.push(`Bối cảnh: ${settingDesc}`);
    }
  }

  // 4. Dialogue
  if (input.dialogue && input.dialogue.length > 0) {
    const langLabel = input.language === "en" ? "tiếng Anh" : "tiếng Việt";
    const lines = input.dialogue.map((d) => {
      const cleanSpeaker = cleanWhitespace(d.speaker);
      const cleanLineText = cleanWhitespace(d.text);
      return `${cleanSpeaker} nói "${cleanLineText}"`;
    });
    parts.push(`Lời thoại bằng ${langLabel}, nói rõ ràng: ${lines.join("; ")}`);
  }

  // 5. Style
  const style = cleanText(input.style);
  if (style.length > 0) {
    parts.push(`Phong cách: ${style}`);
  }

  // 6. Aspect (fixed copy)
  const aspectText =
    input.aspect === "9:16" ? "Khung hình dọc 9:16" : "Khung hình ngang 16:9";
  parts.push(aspectText);

  // 7. Final requirement (fixed)
  const durationSec = input.duration ?? 10;
  parts.push(
    `Yêu cầu: tạo VIDEO ${durationSec} giây có chuyển động và tiếng, không tạo ảnh tĩnh`,
  );

  return parts.map((p) => p.replace(/\.+$/, "") + ".").join(" ");
}
