"use client"

import { useMemo, useState } from "react"
import { Check, Copy, Download, FileCode2 } from "lucide-react"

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
import type { LibraryItemView } from "@/modules/studio/library"
import type { SceneCardData } from "./scene-card"

export interface ScriptJsonDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  video: {
    id: string
    name: string
    idea: string
    style: string
    aspect: string
    language: string
  }
  scenes: SceneCardData[]
  characters: LibraryItemView[]
  settings: LibraryItemView[]
  locale: Locale
}

export function ScriptJsonDialog({
  open,
  onOpenChange,
  video,
  scenes,
  characters,
  settings,
  locale,
}: ScriptJsonDialogProps) {
  const isVi = locale === "vi"
  const [copied, setCopied] = useState(false)

  const charSlugMap = useMemo(
    () => new Map(characters.map((c) => [c.id, c.slug])),
    [characters]
  )
  const settingSlugMap = useMemo(
    () => new Map(settings.map((s) => [s.id, s.slug])),
    [settings]
  )

  // Format exactly matching D:\Claude-storage\youtube-channel\remotion\pipeline\ai-muse\script\leaf-picnic.json
  const formattedJson = useMemo(() => {
    const jsonObject = {
      ten: video.idea ? video.idea.slice(0, 120) : video.name,
      phong_cach:
        video.style ||
        "Hoạt hình 3D điện ảnh dễ thương, màu tươi, nắng ấm, chuyển động mượt mà.",
      canh: scenes.map((s, idx) => {
        const charSlugs = s.characterIds
          .map((id) => charSlugMap.get(id))
          .filter(Boolean) as string[]

        const settingSlug = s.settingId
          ? settingSlugMap.get(s.settingId) ?? null
          : null

        const sceneObj: Record<string, unknown> = {
          id: `c${String(idx + 1).padStart(2, "0")}`,
          nhan_vat: charSlugs,
          boi_canh: settingSlug,
          hanh_dong: s.action,
          thoi_luong: s.duration ?? 10,
          noi_tiep:
            idx === 0
              ? "Bắt đầu cảnh mở màn."
              : `Nối tiếp nhịp chuyển từ cảnh c${String(idx).padStart(2, "0")}.`,
        }

        if (s.dialogue && s.dialogue.length > 0) {
          sceneObj.thoai = s.dialogue.map((d) => ({
            nguoi_noi: d.speaker,
            noi_dung: d.text,
            bat_dau: d.start,
            ket_thuc: d.end,
          }))
        }

        return sceneObj
      }),
    }

    return JSON.stringify(jsonObject, null, 2)
  }, [video, scenes, charSlugMap, settingSlugMap])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(formattedJson)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback
    }
  }

  function handleDownload() {
    const blob = new Blob([formattedJson], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${video.name || "script"}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-[calc(100%-2rem)] flex-col p-4 sm:max-w-3xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-6 text-base md:text-lg">
            <FileCode2 className="h-5 w-5 shrink-0 text-primary" />
            {isVi
              ? "Kịch bản định dạng AI Muse (Remotion JSON)"
              : "AI Muse Pipeline Script (Remotion JSON)"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {isVi
              ? "Định dạng JSON chuẩn tương thích với pipeline Remotion AI Muse (như leaf-picnic.json). Sẵn sàng để xuất và render video."
              : "Standard JSON format compatible with the Remotion AI Muse pipeline (like leaf-picnic.json). Ready for export and rendering."}
          </DialogDescription>
        </DialogHeader>

        <div className="my-3 min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-muted/60 p-3">
          <pre className="font-mono text-xs text-foreground/90 whitespace-pre leading-relaxed select-all">
            {formattedJson}
          </pre>
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <div className="text-xs text-muted-foreground">
            {isVi
              ? `${scenes.length} phân cảnh • Tổng thời lượng: ~${scenes.reduce((acc, s) => acc + (s.duration ?? 10), 0)}s`
              : `${scenes.length} scenes • Total duration: ~${scenes.reduce((acc, s) => acc + (s.duration ?? 10), 0)}s`}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopy}
              className="h-8"
            >
              {copied ? (
                <>
                  <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
                  {isVi ? "Đã sao chép" : "Copied"}
                </>
              ) : (
                <>
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                  {isVi ? "Sao chép JSON" : "Copy JSON"}
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleDownload}
              className="h-8"
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {isVi ? "Tải file .json" : "Download .json"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
