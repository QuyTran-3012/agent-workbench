import { taskDisplayName } from "@/modules/ai-office/display-name"
import type { ProjectedTaskInputKind } from "@/modules/ai-office/event-projection"

export interface TaskCardProps {
  taskId?: string
  taskKey: string
  title: string
  state: string
  rawState?: string
  inputKind?: ProjectedTaskInputKind
  itemLabels?: string[]
  reason?: string
  onOpenInput?: () => void
  inputOpenLabel?: string
}

function formatInputReason(
  inputKind?: ProjectedTaskInputKind,
  itemLabels?: string[],
  reason?: string
): string {
  if (reason) return reason
  if (inputKind === "missing_env") {
    return itemLabels && itemLabels.length > 0
      ? `Thiếu biến môi trường: ${itemLabels.join(", ")}`
      : "Thiếu biến môi trường (.env)"
  }
  if (inputKind === "approve_db_delete") {
    return itemLabels && itemLabels.length > 0
      ? `Cần duyệt xóa dữ liệu DB: ${itemLabels.join(", ")}`
      : "Cần duyệt thay đổi dữ liệu DB"
  }
  return "Cần bạn xử lý để chạy tiếp"
}

export function TaskCard({
  taskId,
  taskKey,
  title,
  state,
  rawState,
  inputKind,
  itemLabels,
  reason,
  onOpenInput,
  inputOpenLabel = "Xem cần làm gì",
}: TaskCardProps) {
  const isNeedsInput = rawState === "NEEDS_INPUT"
  const displayName = taskDisplayName({
    id: taskId ?? "",
    key: taskKey,
    title,
  })

  return (
    <li
      tabIndex={0}
      className={`rounded-lg border p-3 focus-visible:outline-2 focus-visible:outline-ring ${
        isNeedsInput
          ? "border-amber-300 bg-amber-50/40 dark:border-amber-700 dark:bg-amber-950/20"
          : ""
      }`}
    >
      <div className="line-clamp-2 text-sm font-medium [overflow-wrap:anywhere]">{displayName}</div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
        <span
          className={
            isNeedsInput
              ? "inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-200"
              : ""
          }
        >
          {state}
        </span>
      </div>
      {isNeedsInput && (
        <div className="mt-2 space-y-2">
          <p className="truncate text-xs text-amber-800 dark:text-amber-300">
            {formatInputReason(inputKind, itemLabels, reason)}
          </p>
          {onOpenInput && (
            <button
              type="button"
              onClick={onOpenInput}
              className="inline-flex items-center rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700"
            >
              {inputOpenLabel}
            </button>
          )}
        </div>
      )}
    </li>
  )
}
