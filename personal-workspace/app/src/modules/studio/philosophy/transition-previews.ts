import path from "node:path"
import { TRANSITION_IDS, type TransitionId } from "../remotion/transitions"
import { storageRoot } from "../storage"

const TRANSITION_BY_ID: ReadonlyMap<string, TransitionId> = new Map(
  TRANSITION_IDS.map((id) => [id, id])
)

/** Thư mục lưu clip xem trước các kiểu chuyển cảnh Philosophy (nằm ngoài git). */
export function transitionPreviewDir(): string {
  return path.join(storageRoot(), "previews", "transitions")
}

/**
 * Trả đường dẫn tuyệt đối tới `<storageRoot>/previews/transitions/<id>.mp4`
 * hoặc `null` nếu `id` không nằm trong `TRANSITION_IDS`.
 */
export function transitionPreviewPath(id: string): string | null {
  if (typeof id !== "string") return null
  const validId = TRANSITION_BY_ID.get(id)
  if (!validId) return null
  return path.join(transitionPreviewDir(), `${validId}.mp4`)
}
