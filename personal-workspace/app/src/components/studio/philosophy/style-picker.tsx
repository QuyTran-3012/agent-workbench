"use client"

import { useState } from "react"
import { Check, Palette } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { StyleView } from "@/modules/studio/philosophy/styles"

const CATEGORY_LABEL: Record<string, string> = {
  illustration: "Minh họa",
  photorealism: "Ảnh thực",
  landscape: "Thiên nhiên & phong cảnh",
}

/** Nút hiện style đang chọn; bấm để mở thư viện style có ảnh xem trước. `inheritLabel` có thì cho chọn "theo video". */
export function StylePicker(props: {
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
}) {
  const { styles, value, onChange, disabled, title, emptyLabel, inheritLabel, allowApplyAll, size = "sm" } = props
  const [open, setOpen] = useState(false)
  const current = styles.find((s) => s.id === value)
  const groups = Object.keys(CATEGORY_LABEL).map((c) => ({ c, items: styles.filter((s) => s.category === c) })).filter((g) => g.items.length)

  const pick = (id: string | null, all = false) => {
    setOpen(false)
    onChange(id, all)
  }

  return (
    <>
      <Button type="button" variant="outline" size={size} disabled={disabled} onClick={() => setOpen(true)}>
        <Palette className="size-4" /> {current ? current.name : emptyLabel}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto p-5 sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="text-xs">Ảnh xem trước chỉ minh họa; ảnh thật do model ảnh tạo theo prompt của style.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant={value === null ? "default" : "outline"} size="sm" onClick={() => pick(null)}>
              {inheritLabel ?? "Không dùng style"}
            </Button>
          </div>
          {groups.map((g) => (
            <section key={g.c} className="space-y-2">
              <h3 className="text-xs font-medium text-muted-foreground">{CATEGORY_LABEL[g.c]}</h3>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {g.items.map((s) => (
                  <li key={s.id} className={cn("overflow-hidden rounded-lg border", s.id === value ? "border-primary ring-1 ring-primary" : "border-border")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.previewImage} alt={s.name} loading="lazy" className="aspect-video w-full object-cover" />
                    <div className="space-y-1.5 p-2">
                      <p className="flex items-center gap-1 text-sm font-medium">
                        {s.id === value && <Check className="size-3.5 text-primary" />}
                        {s.name}
                      </p>
                      <p className="line-clamp-3 text-xs text-muted-foreground [overflow-wrap:anywhere]">{s.detailsStyle}</p>
                      {s.suitableFor.length > 0 && <p className="text-xs text-muted-foreground">Hợp: {s.suitableFor.join(", ")}</p>}
                      <div className="flex gap-1" aria-hidden>
                        {s.palette.map((c) => (
                          <span key={c} className="size-3.5 rounded-full border border-border" style={{ background: c }} />
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <Button type="button" size="xs" variant="outline" onClick={() => pick(s.id)}>Chọn</Button>
                        {allowApplyAll && (
                          <Button type="button" size="xs" variant="outline" onClick={() => pick(s.id, true)}>Chọn cho mọi cảnh</Button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </DialogContent>
      </Dialog>
    </>
  )
}
