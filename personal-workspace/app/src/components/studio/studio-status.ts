export type StatusBadgeConfig = {
  label: { vi: string; en: string }
  compactLabel: { vi: string; en: string }
  className: string
  dotClassName: string
}

export const STUDIO_STATUS_CONFIG: Record<string, StatusBadgeConfig> = {
  draft: {
    label: { vi: "Bản nháp", en: "Draft" },
    compactLabel: { vi: "Bản nháp", en: "Draft" },
    className: "border-border bg-muted/60 text-muted-foreground",
    dotClassName: "bg-muted-foreground/70",
  },
  writing_script: {
    label: { vi: "Đang viết kịch bản", en: "Writing script" },
    compactLabel: { vi: "Đang viết", en: "Writing" },
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClassName: "bg-amber-500 animate-pulse",
  },
  editing: {
    label: { vi: "Đang chỉnh sửa", en: "Editing" },
    compactLabel: { vi: "Đang sửa", en: "Editing" },
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    dotClassName: "bg-sky-500",
  },
  awaiting_review: {
    label: { vi: "Chờ duyệt kịch bản", en: "Awaiting review" },
    compactLabel: { vi: "Chờ duyệt", en: "Review" },
    className:
      "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
    dotClassName: "bg-teal-500",
  },
  generating_clips: {
    label: { vi: "Đang tạo clips", en: "Generating clips" },
    compactLabel: { vi: "Tạo clips", en: "Generating" },
    className:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300",
    dotClassName: "bg-purple-500 animate-pulse",
  },
  // Trạng thái hiển thị (không lưu): đang render demo.
  rendering: {
    label: { vi: "Đang render demo", en: "Rendering demo" },
    compactLabel: { vi: "Đang render", en: "Rendering" },
    className:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300",
    dotClassName: "bg-purple-500 animate-pulse",
  },
  ready: {
    label: { vi: "Hoàn tất", en: "Ready" },
    compactLabel: { vi: "Hoàn tất", en: "Ready" },
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClassName: "bg-emerald-500",
  },
  failed: {
    label: { vi: "Thất bại", en: "Failed" },
    compactLabel: { vi: "Thất bại", en: "Failed" },
    className: "border-destructive/30 bg-destructive/10 text-destructive",
    dotClassName: "bg-destructive",
  },
}

export function getStudioStatusConfig(status: string): StatusBadgeConfig {
  return (
    STUDIO_STATUS_CONFIG[status] ?? {
      label: { vi: status, en: status },
      compactLabel: { vi: status, en: status },
      className: "border-border bg-muted text-muted-foreground",
      dotClassName: "bg-muted-foreground",
    }
  )
}
