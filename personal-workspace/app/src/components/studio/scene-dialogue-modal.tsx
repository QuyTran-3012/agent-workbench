"use client"

import { useMemo, useState } from "react"
import {
  AlertTriangle,
  Clock,
  MessageSquare,
  Plus,
  Trash2,
  User,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { LibraryItemView } from "@/modules/studio/library"
import {
  validateDialogue,
  type DialogueLine,
} from "@/modules/studio/script-schema"

export interface SceneDialogueModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sceneNumber: number
  dialogue: DialogueLine[]
  duration: number
  availableCharacters: LibraryItemView[]
  sceneCharacterIds: string[]
  onChange: (updatedDialogue: DialogueLine[]) => void
  locale: Locale
}

export function SceneDialogueModal({
  open,
  onOpenChange,
  sceneNumber,
  dialogue,
  duration,
  availableCharacters,
  sceneCharacterIds,
  onChange,
  locale,
}: SceneDialogueModalProps) {
  const isVi = locale === "vi"
  const [lines, setLines] = useState<DialogueLine[]>(dialogue)

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setLines(dialogue)
    }
    onOpenChange(nextOpen)
  }

  const charMap = useMemo(
    () => new Map(availableCharacters.map((c) => [c.id, c])),
    [availableCharacters]
  )

  const sceneChars = useMemo(() => {
    return sceneCharacterIds
      .map((id) => charMap.get(id))
      .filter(Boolean) as LibraryItemView[]
  }, [sceneCharacterIds, charMap])

  const validation = useMemo(() => {
    return validateDialogue(lines, duration)
  }, [lines, duration])

  function handleAddLine() {
    if (lines.length >= 2) return
    const last = lines[lines.length - 1]
    const nextStart = last
      ? Math.min(duration, Math.round((last.end + 0.5) * 10) / 10)
      : 0
    const nextEnd = Math.min(
      duration,
      Math.round(Math.min(duration, nextStart + 3.0) * 10) / 10
    )

    const defaultSpeaker =
      sceneChars[0]?.name || (isVi ? "Người nói" : "Speaker")

    const newLine: DialogueLine = {
      speaker: defaultSpeaker,
      text: "",
      start: nextStart,
      end: nextEnd,
    }
    setLines([...lines, newLine])
  }

  function handleUpdateLine(
    idx: number,
    field: keyof DialogueLine,
    value: string | number
  ) {
    const next = [...lines]
    next[idx] = { ...next[idx], [field]: value }
    setLines(next)
  }

  function handleRemoveLine(idx: number) {
    setLines(lines.filter((_, i) => i !== idx))
  }

  function handleConfirm() {
    onChange(lines)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-[calc(100%-2rem)] flex-col p-4 sm:max-w-2xl sm:p-6">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2 text-base md:text-lg">
              <MessageSquare className="h-5 w-5 text-primary" />
              {isVi
                ? `Lời thoại phân cảnh — Cảnh ${sceneNumber}`
                : `Scene Dialogue — Scene ${sceneNumber}`}
            </DialogTitle>
            <span className="flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              <Clock className="h-3 w-3" />
              {isVi ? `Clip ${duration}s` : `${duration}s clip`}
            </span>
          </div>
          <DialogDescription className="text-xs">
            {isVi
              ? `Thiết lập tối đa 2 câu thoại ngắn. Thời gian nói phải nằm gọn trong ${duration} giây của cảnh này.`
              : `Configure up to 2 short dialogue lines. Spoken times must be within the ${duration} seconds of this clip.`}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-[200px] overflow-y-auto space-y-4 my-2 pr-1">
          {lines.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-10 text-center text-muted-foreground bg-muted/10">
              <MessageSquare className="h-8 w-8 mb-2 opacity-40" />
              <p className="text-sm font-medium">
                {isVi ? "Không có thoại trong cảnh này" : "No dialogue in this scene"}
              </p>
              <p className="text-xs mt-1 text-muted-foreground/80">
                {isVi
                  ? "Cảnh này sẽ là cảnh diễn xuất động tác hoặc âm thanh môi trường."
                  : "This scene will rely on ambient sound and visual actions."}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddLine}
                className="mt-4 h-8 text-xs"
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                {isVi ? "Thêm câu thoại đầu tiên" : "Add first dialogue line"}
              </Button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {lines.map((line, idx) => {
                const lineDuration =
                  !Number.isNaN(line.end) && !Number.isNaN(line.start)
                    ? Math.round((line.end - line.start) * 10) / 10
                    : 0

                // Timeline percentage relative to clip duration
                const leftPercent = Math.max(
                  0,
                  Math.min(100, ((line.start || 0) / duration) * 100)
                )
                const widthPercent = Math.max(
                  4,
                  Math.min(100 - leftPercent, (lineDuration / duration) * 100)
                )

                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-xs"
                  >
                    <div className="flex items-center justify-between border-b pb-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                          #{idx + 1}
                        </span>
                        <span className="text-xs font-semibold">
                          {isVi ? `Câu thoại ${idx + 1}` : `Dialogue #${idx + 1}`}
                        </span>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveLine(idx)}
                        className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        title={isVi ? "Xóa câu này" : "Delete line"}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    {/* Speaker selection / input */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">
                        {isVi ? "Người nói (Nhân vật)" : "Speaker"}
                      </Label>
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          value={line.speaker}
                          onChange={(e) =>
                            handleUpdateLine(idx, "speaker", e.target.value)
                          }
                          placeholder={isVi ? "Tên người nói..." : "Speaker name..."}
                          className="h-8.5 text-xs flex-1 min-w-[160px]"
                        />

                        {/* Quick pick from scene characters */}
                        {sceneChars.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              handleUpdateLine(idx, "speaker", c.name)
                            }
                            className={cn(
                              "inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors",
                              line.speaker === c.name
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted"
                            )}
                          >
                            <User className="h-3 w-3" />
                            {c.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Spoken text */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">
                        {isVi ? "Nội dung câu nói" : "Spoken line"}
                      </Label>
                      <Input
                        value={line.text}
                        onChange={(e) =>
                          handleUpdateLine(idx, "text", e.target.value)
                        }
                        placeholder={
                          isVi
                            ? "Nhập câu nói của nhân vật..."
                            : "Enter spoken line..."
                        }
                        className="h-8.5 text-xs"
                      />
                    </div>

                    {/* Precise Timing Section */}
                    <div className="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-primary" />
                          {isVi ? "Phân đoạn thời gian nói:" : "Speech timing segment:"}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-primary tabular-nums">
                          {isVi ? "Thời lượng:" : "Duration:"} {lineDuration}s
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] text-muted-foreground font-medium">
                            {isVi ? "Từ giây (Bắt đầu)" : "From second (Start)"}
                          </label>
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              step="0.1"
                              min="0"
                              max={duration}
                              value={Number.isNaN(line.start) ? "" : line.start}
                              onChange={(e) =>
                                handleUpdateLine(
                                  idx,
                                  "start",
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className="h-8 text-xs font-mono tabular-nums"
                            />
                            <span className="text-xs text-muted-foreground font-mono">
                              s
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] text-muted-foreground font-medium">
                            {isVi ? "Đến giây (Kết thúc)" : "To second (End)"}
                          </label>
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              step="0.1"
                              min="0"
                              max={duration}
                              value={Number.isNaN(line.end) ? "" : line.end}
                              onChange={(e) =>
                                handleUpdateLine(
                                  idx,
                                  "end",
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              className="h-8 text-xs font-mono tabular-nums"
                            />
                            <span className="text-xs text-muted-foreground font-mono">
                              s
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Visual Timeline bar */}
                      <div className="pt-1">
                        <div className="relative h-2.5 w-full rounded-full bg-muted/80 overflow-hidden border border-border/60">
                          <div
                            style={{
                              left: `${leftPercent}%`,
                              width: `${widthPercent}%`,
                            }}
                            className="absolute top-0 bottom-0 rounded-full bg-primary/80 transition-all duration-150"
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-muted-foreground font-mono mt-1 px-0.5">
                          <span>0s</span>
                          <span>{duration / 2}s</span>
                          <span>{duration}s</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}

              {lines.length < 2 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddLine}
                  className="w-full border-dashed h-9 text-xs"
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  {isVi ? "Thêm câu thoại thứ 2 (tối đa 2)" : "Add second line (max 2)"}
                </Button>
              )}
            </div>
          )}

          {/* Validation Alert */}
          {!validation.ok && (
            <div className="flex items-center gap-2 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {validation.reason === "RANGE" &&
                  (isVi
                    ? `Mốc giây thoại phải nằm trong khoảng 0 đến ${duration} giây (tối đa 1 chữ số thập phân).`
                    : `Dialogue timestamps must be between 0 and ${duration}s (max 1 decimal digit).`)}
                {validation.reason === "ORDER" &&
                  (isVi
                    ? "Mốc giây kết thúc phải lớn hơn mốc bắt đầu."
                    : "End timestamp must be strictly greater than start timestamp.")}
                {validation.reason === "OVERLAP" &&
                  (isVi
                    ? "Các câu thoại không được chồng lấn thời gian nói lên nhau."
                    : "Dialogue lines cannot overlap each other in time.")}
              </span>
            </div>
          )}
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <span className="text-xs text-muted-foreground">
            {isVi ? `${lines.length}/2 câu thoại` : `${lines.length}/2 lines`}
          </span>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8"
            >
              {isVi ? "Hủy" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleConfirm}
              className="h-8"
              disabled={!validation.ok}
            >
              {isVi ? "Áp dụng thoại" : "Apply dialogue"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
