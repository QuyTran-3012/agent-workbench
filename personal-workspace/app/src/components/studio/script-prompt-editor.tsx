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
import type { PipelineId } from "@/modules/studio/pipelines"
import { SCRIPT_PROMPT_MAX_CHARS } from "@/modules/studio/script-prompt"

const COPY: Partial<Record<PipelineId, { descVi: string; descEn: string; langVi: string; langEn: string }>> & { ai_muse: { descVi: string; descEn: string; langVi: string; langEn: string } } = {
  ai_muse: {
    descVi: "Tự dựng từ form, nhân vật và bối cảnh đã chọn. Bạn có thể xem và sửa trước khi tạo.",
    descEn: "Built from the form and the selected characters and setting. You can review and edit it before creating.",
    langVi:
      "Prompt viết bằng tiếng Anh. Khóa JSON và mô tả hình ảnh bằng tiếng Anh; nội dung lời thoại theo ngôn ngữ đã chọn. Với kịch bản hoàn chỉnh, giữ nguyên tên người nói và lời thoại gốc.",
    langEn:
      "The prompt is written in English. JSON keys and visual descriptions are English; dialogue text follows the selected language. Finished scripts keep the original speaker names and dialogue.",
  },
  philosophy: {
    descVi: "Tự dựng từ ý tưởng, ngôn ngữ và tỷ lệ khung. Phong cách ảnh chọn sau ở trang chi tiết.",
    descEn: "Built from the idea, language and aspect ratio. The image style is chosen later on the detail page.",
    // Khớp PHILO_SYSTEM_PROMPT: rule 11 chỉ nêu narration, title, caption, hashtag; "visual" là minh họa để tìm/tạo ảnh.
    langVi:
      "Khóa JSON luôn là tiếng Anh; lời kể, tiêu đề, caption và hashtag theo ngôn ngữ đã chọn; mô tả hình ảnh (visual) viết để tìm hoặc tạo ảnh minh họa.",
    langEn:
      "JSON keys are always English; narration, titles, captions and hashtags follow the selected language; each visual describes an illustration to find or generate.",
  },
}

export interface ScriptPromptEditorProps {
  locale: Locale
  pipeline: PipelineId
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
  pipeline,
  generated,
  custom,
  stale,
  disabled = false,
  onSave,
}: ScriptPromptEditorProps) {
  const isVi = locale === "vi"
  const copy = COPY[pipeline] ?? COPY.ai_muse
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
            {isVi ? copy.descVi : copy.descEn}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={openDialog}>
          <FileText className="mr-1.5 h-4 w-4" />
          {isVi ? "Xem / sửa prompt" : "View / edit prompt"}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        {isVi ? copy.langVi : copy.langEn}
      </p>

      {stale && custom !== null && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs"
        >
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {isVi
              ? "Form đã thay đổi sau lần bạn sửa tay, prompt có thể đã lỗi thời. Bấm \"Giữ bản đã sửa\" hoặc \"Tạo lại từ form\" trước khi tạo."
              : "The form changed after your manual edit, so the prompt may be stale. Choose \"Keep my edit\" or \"Regenerate from form\" before creating."}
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
