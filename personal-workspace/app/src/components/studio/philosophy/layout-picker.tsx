"use client"

import { useState } from "react"
import { Check, LayoutTemplate } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { PhiloLayout } from "@/modules/studio/remotion/philosophy-timing"

export const LAYOUTS: Array<{ id: PhiloLayout; name: string; desc: string; preview: string }> = [
  { id: "fullbleed", name: "Tràn viền", desc: "Ảnh phủ kín khung, phụ đề ở dưới.", preview: "/layout-previews/fullbleed.mp4" },
  { id: "framed", name: "Khung giữa", desc: "Ảnh nét ở giữa trên nền mờ cùng ảnh, tên cảnh ở trên, phụ đề ở dưới.", preview: "/layout-previews/framed.mp4" },
]

/** Nút hiện layout đang chọn; bấm để mở danh sách layout có clip xem trước. */
export function LayoutPicker(props: { value: PhiloLayout; onChange: (id: PhiloLayout) => void; disabled?: boolean }) {
  const { value, onChange, disabled } = props
  const [open, setOpen] = useState(false)
  const current = LAYOUTS.find((l) => l.id === value) ?? LAYOUTS[0]
  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        <LayoutTemplate className="size-4" /> {current.name}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] overflow-y-auto p-5 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Bố cục video</DialogTitle>
            <DialogDescription className="text-xs">Clip mẫu render từ một video có sẵn; áp dụng cho lần render sau.</DialogDescription>
          </DialogHeader>
          <ul className="grid grid-cols-2 gap-3">
            {LAYOUTS.map((l) => (
              <li key={l.id} className={cn("space-y-2 overflow-hidden rounded-lg border p-2", l.id === value ? "border-primary ring-1 ring-primary" : "border-border")}>
                <video src={l.preview} controls muted loop playsInline preload="metadata" className="mx-auto max-h-[50vh] w-full rounded bg-black" />
                <p className="flex items-center gap-1 text-sm font-medium">
                  {l.id === value && <Check className="size-3.5 text-primary" />}
                  {l.name}
                </p>
                <p className="text-xs text-muted-foreground">{l.desc}</p>
                <Button type="button" size="xs" variant="outline" onClick={() => { setOpen(false); onChange(l.id) }}>Chọn</Button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  )
}
