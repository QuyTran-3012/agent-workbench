"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { BookOpen, Code2, Scale } from "lucide-react"
import type { TermDefinition } from "../types"

type TermDialogProps = {
  term: TermDefinition | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function TermDialog({ term, open, onOpenChange }: TermDialogProps) {
  if (!term) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 text-primary text-xs font-semibold uppercase tracking-wider">
            <BookOpen className="h-4 w-4" />
            <span>Thuật ngữ chuyên môn</span>
          </div>
          <DialogTitle className="text-xl font-bold mt-1">
            {term.term}
          </DialogTitle>
          <DialogDescription className="text-sm font-medium text-foreground/80">
            {term.vietnameseTitle}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2 text-sm leading-relaxed">
          {/* Ý nghĩa cốt lõi */}
          <div className="rounded-lg bg-muted/50 p-3.5 border border-border">
            <h4 className="font-semibold text-foreground mb-1">Bản chất kỹ thuật</h4>
            <p className="text-muted-foreground">{term.meaning}</p>
          </div>

          {/* Đánh đổi / lưu ý */}
          {term.tradeOffs && (
            <div className="rounded-lg bg-warning/10 border border-warning/30 p-3.5 text-warning-foreground">
              <div className="flex items-center gap-1.5 font-semibold text-xs uppercase tracking-wider mb-1 text-warning">
                <Scale className="h-4 w-4" />
                <span>Đánh đổi (Trade-offs) & Lưu ý</span>
              </div>
              <p className="text-xs text-foreground/90">{term.tradeOffs}</p>
            </div>
          )}

          {/* Ví dụ code */}
          {term.codeSnippet && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <Code2 className="h-3.5 w-3.5" />
                <span>{term.codeSnippet.caption || "Minh họa thực tế"}</span>
              </div>
              <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-xs overflow-x-auto font-mono border border-slate-800">
                <code>{term.codeSnippet.code}</code>
              </pre>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
