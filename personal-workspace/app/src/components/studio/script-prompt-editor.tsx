"use client"

import { AlertTriangle, FileText, RotateCcw } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Locale } from "@/lib/i18n"
import { SCRIPT_PROMPT_MAX_CHARS } from "@/modules/studio/script-prompt"

export interface ScriptPromptEditorProps {
  locale: Locale
  /** Prompt dựng tự động từ form hiện tại. */
  generated: string
  /** Bản người dùng đã sửa tay (null: dùng bản tự động). */
  custom: string | null
  /** true khi form đổi sau lần sửa tay. */
  stale: boolean
  disabled?: boolean
  /** Lưu bản sửa tay; null = quay về bản tự động. */
  onSave: (value: string | null) => void
}

export function ScriptPromptEditor({
  locale,
  generated,
  custom,
  stale,
  disabled = false,
  onSave,
}: ScriptPromptEditorProps) {
  const isVi = locale === "vi"
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState("")

  const tooLong = draft.length > SCRIPT_PROMPT_MAX_CHARS
  const empty = draft.trim() === ""

  function openDialog() {
    setDraft(custom ?? generated)
    setOpen(true)
  }

  function save() {
    onSave(draft === generated ? null : draft)
    setOpen(false)
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border/80 bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {isVi ? "Prompt gửi cho AI" : "Prompt sent to the AI"}
            {custom !== null && (
              <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-normal text-primary">
                {isVi ? "đã chỉnh tay" : "edited"}
              </span>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {isVi
              ? "Tự dựng từ form và các mục thư viện đã chọn. Bạn có thể xem và sửa trước khi tạo."
              : "Built from the form and the selected library items. You can review and edit it before creating."}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={openDialog}>
          <FileText className="mr-1.5 h-4 w-4" />
          {isVi ? "Xem / sửa prompt" : "View / edit prompt"}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        {isVi
          ? "Prompt viết bằng tiếng Anh. Khóa JSON luôn là tiếng Anh; giá trị (tiêu đề, hành động, lời thoại...) theo ngôn ngữ đã chọn ở trên."
          : "The prompt is written in English. JSON keys are always English; values (title, action, dialogue...) follow the language selected above."}
      </p>

      {stale && custom !== null && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs"
        >
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {isVi
              ? "Form đã thay đổi sau lần bạn sửa tay, prompt có thể đã lỗi thời. Bản sửa tay vẫn được giữ."
              : "The form changed after your manual edit, so the prompt may be stale. Your edit is kept."}
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="xs" onClick={() => onSave(custom)}>
              {isVi ? "Giữ bản đã sửa" : "Keep my edit"}
            </Button>
            <Button type="button" variant="outline" size="xs" onClick={() => onSave(null)}>
              <RotateCcw className="mr-1 h-3 w-3" />
              {isVi ? "Tạo lại từ form" : "Regenerate from form"}
            </Button>
          </div>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-[calc(100%-2rem)] flex-col p-4 sm:max-w-3xl sm:p-6">
          <DialogHeader>
            <DialogTitle>{isVi ? "Prompt tạo kịch bản" : "Script prompt"}</DialogTitle>
            <DialogDescription className="text-xs">
              {isVi
                ? "Đúng nội dung này sẽ được gửi cho AI. Chỉ chứa nhân vật và bối cảnh bạn đã chọn."
                : "This exact text is sent to the AI. It only contains the characters and setting you selected."}
            </DialogDescription>
          </DialogHeader>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            className="min-h-[50vh] w-full flex-1 resize-y rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p className={tooLong ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
            {draft.length.toLocaleString()} / {SCRIPT_PROMPT_MAX_CHARS.toLocaleString()}
          </p>
          <DialogFooter className="gap-2 sm:justify-between">
            <Button type="button" variant="ghost" onClick={() => setDraft(generated)}>
              <RotateCcw className="mr-1.5 h-4 w-4" />
              {isVi ? "Khôi phục bản tự động" : "Restore generated"}
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {isVi ? "Hủy" : "Cancel"}
              </Button>
              <Button type="button" disabled={tooLong || empty} onClick={save}>
                {isVi ? "Lưu" : "Save"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
