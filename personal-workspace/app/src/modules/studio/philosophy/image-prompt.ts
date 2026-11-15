const IMAGE_SUFFIX = "No text, letters, captions or watermarks in the image."

export type PromptStyle = { masterPrompt: string; lighting?: string | null; negativePrompt?: string | null }

/** Prompt gửi tới model ảnh; dùng chung cho server (gửi đi) và giao diện (xem lại). */
export function buildImagePrompt(visual: string, style?: PromptStyle | null, aspect: "16:9" | "9:16" = "9:16"): string {
  const parts = [visual.trim()]
  if (style) {
    // Master prompt của thư viện viết cho khung dọc; đổi theo khung thật của video.
    const master = style.masterPrompt.replace(/vertical 9:16/gi, aspect === "16:9" ? "horizontal 16:9" : "vertical 9:16")
    parts.push(`Style: ${master}`)
    if (style.lighting) parts.push(`Lighting: ${style.lighting}`)
    if (style.negativePrompt) parts.push(`Avoid: ${style.negativePrompt}`)
  }
  parts.push(IMAGE_SUFFIX)
  return parts.join("\n\n")
}
