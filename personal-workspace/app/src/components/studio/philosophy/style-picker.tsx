"use client"

import { useState } from "react"
import { Check, Palette } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { StyleView } from "@/modules/studio/philosophy/styles"

export const CATEGORY_LABELS: Record<string, string> = {
  // 3 nhóm cũ
  illustration: "Minh họa",
  photorealism: "Ảnh thực",
  landscape: "Thiên nhiên & phong cảnh",
  // 8 nhóm nguồn (category slugs từ types.ts)
  "cinematic-film": "Cinematic & Film",
  "animation-2d": "2D Animation & Illustration",
  "nature-landscape": "Nature & Landscape",
  "surreal-artistic": "Surrealism & Artistic",
  "animation-3d": "3D Animation & Fantasy",
  "digital-futuristic": "Modern Digital & Futuristic",
  "retro-nostalgic": "Retro & Nostalgic",
  "dark-experimental": "Dark & Experimental",
  // Nhãn trực tiếp nếu category là tên nhóm nguồn
  "Cinematic & Film": "Cinematic & Film",
  "2D Animation & Illustration": "2D Animation & Illustration",
  "Nature & Landscape": "Nature & Landscape",
  "Surrealism & Artistic": "Surrealism & Artistic",
  "3D Animation & Fantasy": "3D Animation & Fantasy",
  "Modern Digital & Futuristic": "Modern Digital & Futuristic",
  "Retro & Nostalgic": "Retro & Nostalgic",
  "Dark & Experimental": "Dark & Experimental",
}

export function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? (category.trim() ? category : "Khác")
}

export interface StyleGroup {
  category: string
  label: string
  items: StyleView[]
}

export function groupStyles(styles: StyleView[]): StyleGroup[] {
  const groupsMap = new Map<string, StyleView[]>()
  for (const s of styles) {
    const cat = s.category || "unknown"
    const list = groupsMap.get(cat)
    if (list) {
      list.push(s)
    } else {
      groupsMap.set(cat, [s])
    }
  }

  return Array.from(groupsMap.entries()).map(([category, items]) => ({
    category,
    label: getCategoryLabel(category),
    items,
  }))
}

export function isValidColorValue(c: string): boolean {
  if (!c || typeof c !== "string") return false
  const trimmed = c.trim()
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return true
  }
  if (/^(rgb|hsl)a?\(.+\)$/i.test(trimmed)) {
    return true
  }
  return false
}

export function hasValidPreview(src?: string | null): boolean {
  return typeof src === "string" && src.trim().length > 0
}

export function handleStylePick(
  id: string | null,
  all: boolean | undefined,
  onChange: (id: string | null, applyToAll?: boolean) => void
) {
  onChange(id, all)
}

export interface StylePickerProps {
  styles: StyleView[]
  value: string | null
  onChange: (id: string | null, applyToAll?: boolean) => void
  disabled?: boolean
  title: string
  emptyLabel: string
  inheritLabel?: string
  /** Chỉ video mới có "áp dụng cho tất cả cảnh". */
  allowApplyAll?: boolean
  size?: "sm" | "xs"
  open?: boolean
  onOpenChange?: (open: boolean) => void
  defaultOpen?: boolean
}

export function StylePickerPanel(props: {
  styles: StyleView[]
  value: string | null
  title: string
  inheritLabel?: string
  allowApplyAll?: boolean
  onPick: (id: string | null, all?: boolean) => void
}) {
  const { styles, value, title, inheritLabel, allowApplyAll, onPick } = props
  const groups = groupStyles(styles)

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="text-xs">
          Ảnh xem trước chỉ minh họa; ảnh thật do model ảnh tạo theo prompt của style.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={value === null ? "default" : "outline"}
          size="sm"
          onClick={() => onPick(null)}
        >
          {inheritLabel ?? "Không dùng style"}
        </Button>
      </div>
      {groups.map((g) => (
        <section key={g.category} className="space-y-2">
          <h3 className="text-xs font-medium text-muted-foreground">{g.label}</h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {g.items.map((s) => {
              const validSwatches = s.palette.filter(isValidColorValue)
              return (
                <li
                  key={s.id}
                  className={cn(
                    "overflow-hidden rounded-lg border",
                    s.id === value ? "border-primary ring-1 ring-primary" : "border-border"
                  )}
                >
                  {hasValidPreview(s.previewImage) ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={s.previewImage}
                      alt={s.name}
                      loading="lazy"
                      className="aspect-video w-full object-cover"
                    />
                  ) : (
                    <div
                      className="flex aspect-video w-full items-center justify-center bg-muted text-muted-foreground"
                      aria-hidden="true"
                      data-slot="style-preview-placeholder"
                    >
                      <Palette className="size-8 opacity-40" />
                    </div>
                  )}
                  <div className="space-y-1.5 p-2">
                    <div>
                      <p className="flex items-center gap-1 text-sm font-medium">
                        {s.id === value && <Check className="size-3.5 text-primary shrink-0" />}
                        <span>{s.name}</span>
                      </p>
                      {s.sourceLabel ? (
                        <p className="text-[11px] text-muted-foreground">{s.sourceLabel}</p>
                      ) : null}
                    </div>
                    <p className="line-clamp-3 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                      {s.detailsStyle}
                    </p>
                    {s.suitableFor.length > 0 && (
                      <p className="text-xs text-muted-foreground">Hợp: {s.suitableFor.join(", ")}</p>
                    )}
                    {validSwatches.length > 0 ? (
                      <div className="flex gap-1" aria-hidden="true">
                        {validSwatches.map((c) => (
                          <span
                            key={c}
                            className="size-3.5 rounded-full border border-border"
                            style={{ background: c }}
                          />
                        ))}
                      </div>
                    ) : s.paletteDescription ? (
                      <p className="line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        Màu: {s.paletteDescription}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Button type="button" size="xs" variant="outline" onClick={() => onPick(s.id)}>
                        Chọn
                      </Button>
                      {allowApplyAll && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => onPick(s.id, true)}
                        >
                          Chọn cho mọi cảnh
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </>
  )
}

/** Nút hiện style đang chọn; bấm để mở thư viện style có ảnh xem trước. `inheritLabel` có thì cho chọn "theo video". */
export function StylePicker(props: StylePickerProps) {
  const {
    styles,
    value,
    onChange,
    disabled,
    title,
    emptyLabel,
    inheritLabel,
    allowApplyAll,
    size = "sm",
    open: controlledOpen,
    onOpenChange,
    defaultOpen = false,
  } = props

  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : uncontrolledOpen

  const setOpen = (next: boolean) => {
    if (!isControlled) {
      setUncontrolledOpen(next)
    }
    onOpenChange?.(next)
  }

  const current = styles.find((s) => s.id === value)

  const pick = (id: string | null, all = false) => {
    setOpen(false)
    handleStylePick(id, all, onChange)
  }

  return (
    <>
      <Button type="button" variant="outline" size={size} disabled={disabled} onClick={() => setOpen(true)}>
        <Palette className="size-4" /> {current ? current.name : emptyLabel}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto p-5 sm:max-w-3xl">
          <StylePickerPanel
            styles={styles}
            value={value}
            title={title}
            inheritLabel={inheritLabel}
            allowApplyAll={allowApplyAll}
            onPick={pick}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}

