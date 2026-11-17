import { philoDimensions } from "../remotion/philosophy-timing"

const IMAGE_SUFFIX = "No text, letters, captions or watermarks in the image."

export type PromptStyle = { masterPrompt: string; lighting?: string | null; negativePrompt?: string | null; composition?: string | null }

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

/** Tỉ lệ ghi vào prompt: tràn màn hình = tỉ lệ video; khung giữa = 100% x 80% khung video (dọc 45:64, ngang 20:9). */
export function frameRatio(layout: string, aspect: "16:9" | "9:16"): string {
  if (layout !== "framed") return aspect
  const { width, height } = philoDimensions(aspect)
  const h = Math.round(height * 0.8)
  const d = gcd(width, h)
  return `${width / d}:${h / d}`
}

/** Prompt gửi tới model ảnh; dùng chung cho server (gửi đi) và giao diện (xem lại). `ratio` là tỉ lệ ghi trong chữ (mặc định = aspect). */
export function buildImagePrompt(visual: string, style?: PromptStyle | null, aspect: "16:9" | "9:16" = "9:16", ratio: string = aspect): string {
  const wide = aspect === "16:9"
  const vi = wide ? "ngang" : "dọc"
  const en = wide ? "horizontal" : "vertical"
  // Mô tả cảnh do AI viết thường ghi sẵn khung hình ("Khung dọc 9:16"); đổi theo khung thật.
  const frame = visual
    .trim()
    .replace(/khung(?:\s+h[ìi]nh)?\s+(?:dọc|ngang)(?:\s*\d+:\d+)?/gi, `Khung hình ${vi} ${ratio}`)
    .replace(/(?:vertical|horizontal)\s+\d+:\d+/gi, `${en} ${ratio}`)
  const parts = [frame]
  parts.push(
    ratio === aspect
      ? `Frame: ${en} ${aspect}, fill the whole frame.`
      : `Frame: ${en} ${aspect} image; keep the main subject inside the central ${ratio} area, which is the part shown in the video.`
  )
  if (style) {
    parts.push("Priority: follow the scene description, including its lighting, first; use the style below only for look, palette and texture.")
    // Master prompt của thư viện viết cho khung dọc; đổi theo khung thật.
    const master = style.masterPrompt.replace(/(?:vertical|horizontal)\s+\d+:\d+/gi, `${en} ${ratio}`)
    parts.push(`Style: ${master}`)
    if (style.lighting) parts.push(`Lighting: ${style.lighting}`)
    if (style.composition) parts.push(`Composition: ${style.composition}`)
    if (style.negativePrompt) parts.push(`Avoid: ${style.negativePrompt}`)
  }
  parts.push(IMAGE_SUFFIX)
  return parts.join("\n\n")
}
