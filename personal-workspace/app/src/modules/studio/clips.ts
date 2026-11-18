import { samePromptIgnoringContinuity } from "./prompt"

export type ClipView = {
  id: string
  version: number
  width: number
  height: number
  sizeBytes: number
  genMs: number
  attempts: number
  orientationWarning: boolean
  createdAt: Date
  accountName: string | null
  sentPrompt?: string | null
}

export type SceneClipStatus = "none" | "ok" | "stale" | "needs_fix"

export function sceneClipState(
  scene: { needsFix: boolean },
  selectedClip: { prompt: string } | null,
  currentPrompt: string
): SceneClipStatus {
  if (scene.needsFix) {
    return "needs_fix"
  }
  if (!selectedClip) {
    return "none"
  }
  if (!samePromptIgnoringContinuity(selectedClip.prompt, currentPrompt)) {
    return "stale"
  }
  return "ok"
}

/**
 * Chuẩn hóa thông báo lỗi trả về từ action `sendToMuse` cho UI.
 */
export function formatSendToMuseError(
  code: string,
  locale: "vi" | "en"
): string {
  const isVi = locale === "vi"
  if (code === "NO_MUSE_ACCOUNT") {
    return isVi
      ? "Chưa chọn tài khoản Muse cho video. Vui lòng chọn tài khoản trước."
      : "No Muse account configured for this video. Please select an account first."
  }
  if (code === "BUSY") {
    return isVi
      ? "Đang có tác vụ xử lý trên video này. Vui lòng chờ."
      : "A job is already running on this video. Please wait."
  }
  if (code === "NOTHING_TO_DO") {
    return isVi
      ? "Mọi cảnh đã có clip hoàn chỉnh."
      : "All scenes already have completed clips."
  }
  return isVi
    ? "Không thể gửi sang Muse. Vui lòng thử lại."
    : "Failed to send to Muse. Please retry."
}
