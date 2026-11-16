/**
 * Trích xuất toàn bộ văn bản lời thoại trong kịch bản cảnh Muse thành một chuỗi duy nhất:
 * ghép các câu thoại theo thứ tự, cắt bỏ khoảng trắng thừa, ngăn cách bằng một dấu cách (không kèm tên nhân vật).
 * Trả về "" nếu không có lời thoại hoặc lời thoại rỗng.
 */
export function museVoiceText(dialogue: unknown): string {
  if (!Array.isArray(dialogue) || dialogue.length === 0) return ""

  const parts: string[] = []
  for (const item of dialogue) {
    if (
      typeof item === "object" &&
      item !== null &&
      "text" in item &&
      typeof (item as { text: unknown }).text === "string"
    ) {
      const trimmed = (item as { text: string }).text.trim()
      if (trimmed.length > 0) {
        parts.push(trimmed)
      }
    }
  }

  return parts.join(" ")
}
