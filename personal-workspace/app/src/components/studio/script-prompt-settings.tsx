"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type Item = { key: string; title: string; usedIn: string; value: string }

function PromptRow({ item }: { item: Item }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-sm font-semibold">{item.title}</h3>
        <p className="text-xs text-muted-foreground">Dùng ở: {item.usedIn}</p>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        Xem prompt
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{item.title}</DialogTitle>
            <DialogDescription>Chỉ xem, không sửa được trên web.</DialogDescription>
          </DialogHeader>
          <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-md border border-input bg-background p-3 font-mono text-xs">
            {item.value}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function ScriptPromptSettings({ items }: { items: Item[] }) {
  return (
    <section className="flex max-w-5xl flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-6">
      <div>
        <h2 className="text-base font-semibold tracking-tight">Prompt kịch bản</h2>
        <p className="text-xs text-muted-foreground">Đã khóa, chỉ xem.</p>
      </div>
      {items.map((item) => (
        <PromptRow key={item.key} item={item} />
      ))}
    </section>
  )
}
