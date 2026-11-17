import type { CitCue } from "./cit-client"

/**
 * TTS đôi khi chèn âm thừa (nghe như đọc một cụm lạ) giữa hai câu: cue của câu đó dài bất thường
 * so với số chữ. So tốc độ (giây/ký tự) của từng cue với trung vị của các cue còn lại.
 * shortcut: cần ≥3 cue; cảnh 1-2 câu không phát hiện được, nâng cấp khi có model nhận dạng giọng.
 */
export function hasSuspiciousCue(cues: CitCue[]): boolean {
  const rated = cues
    .map((c) => ({ sec: c.end - c.start, chars: c.text.replace(/\s/g, "").length }))
    .filter((c) => c.chars > 0)
  if (rated.length < 3) return false
  const rates = rated.map((c) => c.sec / c.chars).sort((a, b) => a - b)
  const median = rates[Math.floor(rates.length / 2)]
  return rated.some((c) => c.sec > 1.6 * median * c.chars && c.sec - median * c.chars > 0.8)
}
