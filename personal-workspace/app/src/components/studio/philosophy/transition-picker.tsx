"use client"

import { useState } from "react"
import { ArrowRightLeft, Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { HTML_IN_CANVAS, selectableTransitions, TRANSITIONS, type TransitionId } from "@/modules/studio/remotion/transitions"

/** Ghi nhận id kiểu chuyển cảnh có clip xem trước bị lỗi tải. */
export function markTransitionPreviewFailed(prev: ReadonlySet<string>, id: string): ReadonlySet<string> {
  if (prev.has(id)) return prev
  const next = new Set(prev)
  next.add(id)
  return next
}

export interface TransitionPickerPanelProps {
  value: TransitionId | null
  inheritLabel?: string
  resolvedName?: string
  failedIds?: ReadonlySet<string>
  onPick: (id: TransitionId | null) => void
  onVideoError?: (id: TransitionId) => void
}

/** Danh sách thẻ chuyển cảnh bên trong hộp thoại chọn. */
export function TransitionPickerPanel(props: TransitionPickerPanelProps) {
  const { value, inheritLabel, resolvedName, failedIds, onPick, onVideoError } = props
  const items = selectableTransitions()

  return (
    <>
      <DialogHeader>
        <DialogTitle>Kiểu chuyển cảnh</DialogTitle>
        <DialogDescription className="text-xs">
          Chuyển cảnh 12 khung hình giữa các cảnh; áp dụng cho lần render sau.
        </DialogDescription>
      </DialogHeader>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
        {inheritLabel && (
          <li
            key="__inherit__"
            className={cn(
              "flex min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-lg border p-2.5",
              value === null ? "border-primary ring-1 ring-primary" : "border-border"
            )}
          >
            <div className="space-y-1.5">
              <div className="flex aspect-[9/16] max-h-56 w-full items-center justify-center rounded border border-dashed border-border bg-muted/40 p-3 text-center text-xs text-muted-foreground">
                {resolvedName ? `Dùng kiểu của video: ${resolvedName}` : "Dùng kiểu chuyển cảnh của video"}
              </div>
              <p className="flex items-center gap-1 text-sm font-medium [overflow-wrap:anywhere]">
                {value === null && <Check className="size-3.5 shrink-0 text-primary" />}
                {inheritLabel}
              </p>
              <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                Tự động đổi theo thiết lập chuyển cảnh chung của video.
              </p>
            </div>
            <Button type="button" size="xs" variant="outline" className="self-start" onClick={() => onPick(null)}>
              Chọn
            </Button>
          </li>
        )}
        {items.map((t) => (
          <li
            key={t.id}
            className={cn(
              "flex min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-lg border p-2.5",
              t.id === value ? "border-primary ring-1 ring-primary" : "border-border"
            )}
          >
            <div className="space-y-1.5">
              {failedIds?.has(t.id) ? (
                <div className="flex aspect-[9/16] max-h-56 w-full items-center justify-center rounded border border-dashed border-border bg-muted/40 p-3 text-center text-xs text-muted-foreground">
                  Chưa có clip xem trước
                </div>
              ) : (
                <video
                  src={`/api/studio/transition-previews/${t.id}`}
                  controls
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  onError={() => onVideoError?.(t.id)}
                  className="mx-auto max-h-56 w-full rounded bg-black"
                />
              )}
              <p className="flex items-center gap-1 text-sm font-medium [overflow-wrap:anywhere]">
                {t.id === value && <Check className="size-3.5 shrink-0 text-primary" />}
                {t.name}
              </p>
              <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{t.desc}</p>
              {HTML_IN_CANVAS === "render-only" && t.needsHtmlInCanvas && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 [overflow-wrap:anywhere]">
                  Player có thể không hiện; xem đúng khi render
                </p>
              )}
            </div>
            <Button type="button" size="xs" variant="outline" className="self-start" onClick={() => onPick(t.id)}>
              Chọn
            </Button>
          </li>
        ))}
      </ul>
    </>
  )
}

export interface TransitionPickerProps {
  value: TransitionId | null
  onChange: (id: TransitionId | null) => void
  disabled?: boolean
  inheritLabel?: string
  resolvedName?: string
}

/** Nút hiện kiểu chuyển cảnh đang chọn; bấm để mở danh sách có clip xem trước. */
export function TransitionPicker(props: TransitionPickerProps) {
  const { value, onChange, disabled, inheritLabel, resolvedName } = props
  const [open, setOpen] = useState(false)
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(() => new Set())
  const current = value !== null ? (TRANSITIONS.find((t) => t.id === value) ?? TRANSITIONS[0]) : null
  const displayLabel = current
    ? current.name
    : inheritLabel && resolvedName
      ? `${inheritLabel}: ${resolvedName}`
      : (resolvedName ?? inheritLabel ?? TRANSITIONS[0].name)

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-slot="transition-picker"
        aria-label={`Chuyển cảnh: ${displayLabel}`}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <ArrowRightLeft className="size-4" /> {displayLabel}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto overflow-x-hidden p-4 sm:max-w-3xl sm:p-5">
          <TransitionPickerPanel
            value={value}
            inheritLabel={inheritLabel}
            resolvedName={resolvedName}
            failedIds={failedIds}
            onPick={(id) => {
              setOpen(false)
              onChange(id)
            }}
            onVideoError={(id) => setFailedIds((prev) => markTransitionPreviewFailed(prev, id))}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
