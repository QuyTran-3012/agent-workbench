"use client"
import { copyText } from "@/lib/copy-text"

import { useState } from "react"
import { Check, Copy, Sparkles } from "lucide-react"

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

export interface ScenePromptModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sceneNumber: number
  prompt: string
  duration: number
  aspect: string
  locale: Locale
}

export function ScenePromptModal({
  open,
  onOpenChange,
  sceneNumber,
  prompt,
  duration,
  aspect,
  locale,
}: ScenePromptModalProps) {
  const isVi = locale === "vi"
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await copyText(prompt)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-[calc(100%-2rem)] flex-col p-4 sm:max-w-2xl sm:p-6">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2 text-base md:text-lg">
              <Sparkles className="h-5 w-5 text-amber-500" />
              {isVi
                ? `Prompt AI Muse — Cảnh ${sceneNumber}`
                : `AI Muse Prompt — Scene ${sceneNumber}`}
            </DialogTitle>
            <div className="flex items-center gap-1.5">
              <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                {duration}s
              </span>
              <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                {aspect}
              </span>
            </div>
          </div>
          <DialogDescription className="text-xs">
            {isVi
              ? "Prompt dự kiến từ dữ liệu hiện tại. Khi gửi, worker bổ sung chỉ dẫn ảnh tham chiếu, ảnh nối và phiên chat tùy lần chạy. Prompt thực tế nằm ở từng phiên bản clip. Mốc thoại dành cho giọng Muse; không thay đổi cách ghép giọng CIT."
              : "Preview from current inputs. The worker adds reference-image, continuity-frame and chat instructions per attempt. Each clip version records its actual prompt. Dialogue timing applies to Muse speech; it does not change CIT voice merging."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-[160px] my-3 rounded-lg border border-border bg-muted/40 p-3.5 overflow-y-auto">
          {prompt ? (
            <p className="font-mono text-xs text-foreground/90 leading-relaxed select-all whitespace-pre-wrap break-words">
              {prompt}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground italic">
              {isVi
                ? "Chưa có nội dung mô tả hành động cho cảnh này."
                : "No action description provided yet for this scene."}
            </p>
          )}
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <span className="text-[11px] text-muted-foreground">
            {isVi
              ? `Độ dài: ${prompt.length} ký tự`
              : `Length: ${prompt.length} characters`}
          </span>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopy}
              className="h-8"
              disabled={!prompt}
            >
              {copied ? (
                <>
                  <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
                  {isVi ? "Đã sao chép" : "Copied"}
                </>
              ) : (
                <>
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                  {isVi ? "Sao chép prompt" : "Copy prompt"}
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8"
            >
              {isVi ? "Đóng" : "Close"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
