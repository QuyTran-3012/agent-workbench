export const TRANSITION_IDS = [
  "fade",
  "dissolve",
  "slide",
  "wipe",
  "flip",
  "clock-wipe",
  "iris",
  "cube",
  "book-flip",
  "swap",
  "push-cut",
  "blur-slide",
  "linear-blur",
  "zoom-blur",
  "zoom-in-out",
  "cross-zoom",
  "dreamy-zoom",
  "crosswarp",
  "ripple",
  "film-burn",
] as const

export type TransitionId = (typeof TRANSITION_IDS)[number]

export const DEFAULT_TRANSITION: TransitionId = "fade"

export const HTML_IN_CANVAS: "both" | "render-only" | "none" = "none"

export const TRANSITIONS: Array<{ id: TransitionId; name: string; desc: string; needsHtmlInCanvas: boolean }> = [
  { id: "fade", name: "Mờ dần", desc: "Cảnh cũ mờ đi và cảnh mới hiện lên êm dịu.", needsHtmlInCanvas: false },
  { id: "dissolve", name: "Tan hạt", desc: "Hai cảnh hòa vào nhau theo hiệu ứng tan mịn.", needsHtmlInCanvas: true },
  { id: "slide", name: "Trượt ngang", desc: "Cảnh mới trượt vào đẩy cảnh cũ ra khỏi khung.", needsHtmlInCanvas: false },
  { id: "wipe", name: "Quét màn", desc: "Đường cắt quét ngang làm lộ dần cảnh mới.", needsHtmlInCanvas: false },
  { id: "flip", name: "Lật thẻ", desc: "Khung hình xoay lật mặt sang cảnh tiếp theo.", needsHtmlInCanvas: false },
  { id: "clock-wipe", name: "Kim đồng hồ", desc: "Mở dần cảnh mới theo vòng xoay kim đồng hồ.", needsHtmlInCanvas: false },
  { id: "iris", name: "Mở tròng", desc: "Vòng tròn mở rộng từ tâm để lộ cảnh mới.", needsHtmlInCanvas: false },
  { id: "cube", name: "Khối lập phương", desc: "Xoay góc 3D như mặt khối lập phương sang cảnh mới.", needsHtmlInCanvas: false },
  { id: "book-flip", name: "Lật trang sách", desc: "Cảnh cũ lật cong như trang sách sang cảnh mới.", needsHtmlInCanvas: true },
  { id: "swap", name: "Hoán đổi", desc: "Hai cảnh tách nhẹ và đổi chỗ cho nhau.", needsHtmlInCanvas: true },
  { id: "push-cut", name: "Đẩy nhanh", desc: "Cảnh mới đẩy dứt khoát thay thế cảnh cũ.", needsHtmlInCanvas: false },
  { id: "blur-slide", name: "Trượt mờ", desc: "Trượt chuyển cảnh kèm vệt mờ chuyển động.", needsHtmlInCanvas: true },
  { id: "linear-blur", name: "Mờ tuyến tính", desc: "Làm mờ theo hướng thẳng rồi rõ dần cảnh mới.", needsHtmlInCanvas: true },
  { id: "zoom-blur", name: "Thu phóng mờ", desc: "Phóng nhanh kèm nhòe tâm rồi hiện cảnh mới.", needsHtmlInCanvas: true },
  { id: "zoom-in-out", name: "Thu vào phóng ra", desc: "Thu nhỏ cảnh cũ và phóng to cảnh mới vào khung.", needsHtmlInCanvas: true },
  { id: "cross-zoom", name: "Phóng chéo", desc: "Phóng mạnh từ tâm để hòa sang cảnh tiếp theo.", needsHtmlInCanvas: true },
  { id: "dreamy-zoom", name: "Phóng mơ màng", desc: "Thu phóng nhẹ nhàng kết hợp làm mềm khung hình.", needsHtmlInCanvas: true },
  { id: "crosswarp", name: "Uốn cong", desc: "Biến dạng mềm bề mặt ảnh khi chuyển sang cảnh mới.", needsHtmlInCanvas: true },
  { id: "ripple", name: "Gợn sóng", desc: "Lan tỏa vòng gợn sóng từ tâm để chuyển cảnh.", needsHtmlInCanvas: true },
  { id: "film-burn", name: "Cháy phim", desc: "Ánh sáng lóe ấm như cuộn phim chuyển sang cảnh mới.", needsHtmlInCanvas: true },
]

const TRANSITION_ID_SET: ReadonlySet<string> = new Set(TRANSITION_IDS)

function isTransitionId(v: unknown): v is TransitionId {
  return typeof v === "string" && TRANSITION_ID_SET.has(v)
}

/** Chuyển giá trị từ DB hoặc input thành TransitionId hợp lệ; giá trị lạ rơi về mặc định. */
export function parseTransition(v: unknown): TransitionId {
  return isTransitionId(v) ? v : DEFAULT_TRANSITION
}

/** Danh sách kiểu chuyển cảnh được mở cho người dùng chọn theo khả năng render hiện tại. */
export function selectableTransitions(): typeof TRANSITIONS {
  return HTML_IN_CANVAS === "none" ? TRANSITIONS.filter((t) => !t.needsHtmlInCanvas) : TRANSITIONS
}

/** Tính kiểu chuyển cảnh vào từng cảnh (phần tử 0 vẫn điền theo fallback nhưng composition bỏ qua). */
export function resolveSceneTransitions(videoDefault: unknown, sceneValues: Array<unknown>): TransitionId[] {
  const fallback = parseTransition(videoDefault)
  return sceneValues.map((v) => (isTransitionId(v) ? v : fallback))
}
