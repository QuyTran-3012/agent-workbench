"use client"

import { useMemo, useState } from "react"
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  GripVertical,
  ImageIcon,
  Plus,
  Trash2,
  User,
  Users,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { LibraryItemView } from "@/modules/studio/library"
import { buildScenePrompt } from "@/modules/studio/prompt"
import {
  validateDialogue,
  type DialogueLine,
} from "@/modules/studio/script-schema"

export interface SceneCardData {
  id?: string
  position: number
  action: string
  characterIds: string[]
  settingId: string | null
  dialogue: DialogueLine[]
  needsFix?: boolean
}

export interface SceneCardProps {
  scene: SceneCardData
  index: number
  totalScenes: number
  locale: Locale
  availableCharacters: LibraryItemView[]
  availableSettings: LibraryItemView[]
  videoLanguage: "vi" | "en"
  videoStyle: string
  videoAspect: "16:9" | "9:16"
  isDragging?: boolean
  onChange: (updated: SceneCardData) => void
  onDelete: () => void
  onMoveUp: () => void
  onMoveDown: () => void
  onDragStart: (e: React.DragEvent) => void
  onDragOver: (e: React.DragEvent) => void
  onDrop: (e: React.DragEvent) => void
  onDragEnd: (e: React.DragEvent) => void
}

export function SceneCard({
  scene,
  index,
  totalScenes,
  locale,
  availableCharacters,
  availableSettings,
  videoLanguage,
  videoStyle,
  videoAspect,
  isDragging = false,
  onChange,
  onDelete,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: SceneCardProps) {
  const isVi = locale === "vi"
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [isCharacterMenuOpen, setIsCharacterMenuOpen] = useState(false)

  const charMap = useMemo(
    () => new Map(availableCharacters.map((c) => [c.id, c])),
    [availableCharacters]
  )
  const settingMap = useMemo(
    () => new Map(availableSettings.map((s) => [s.id, s])),
    [availableSettings]
  )

  // Real-time calculation of Muse prompt as the user types
  const computedPrompt = useMemo(() => {
    const chars: Array<{ description: string }> = []
    for (const cid of scene.characterIds) {
      const c = charMap.get(cid)
      if (c) chars.push({ description: c.description })
    }

    const currentSetting = scene.settingId
      ? settingMap.get(scene.settingId)
      : null
    const settingObj = currentSetting
      ? { description: currentSetting.description }
      : null

    return buildScenePrompt({
      action: scene.action,
      characters: chars,
      setting: settingObj,
      dialogue: scene.dialogue,
      language: videoLanguage,
      style: videoStyle,
      aspect: videoAspect,
    })
  }, [
    scene.action,
    scene.characterIds,
    scene.settingId,
    scene.dialogue,
    charMap,
    settingMap,
    videoLanguage,
    videoStyle,
    videoAspect,
  ])

  // Real-time dialogue validation on client
  const dialogueValidation = useMemo(() => {
    return validateDialogue(scene.dialogue)
  }, [scene.dialogue])

  function handleActionChange(val: string) {
    onChange({ ...scene, action: val })
  }

  function handleAddCharacter(charId: string) {
    if (scene.characterIds.includes(charId)) return
    if (scene.characterIds.length >= 6) return
    onChange({
      ...scene,
      characterIds: [...scene.characterIds, charId],
    })
    setIsCharacterMenuOpen(false)
  }

  function handleRemoveCharacter(charId: string) {
    onChange({
      ...scene,
      characterIds: scene.characterIds.filter((id) => id !== charId),
    })
  }

  function handleSettingChange(settingId: string | null) {
    onChange({ ...scene, settingId })
  }

  function handleAddDialogue() {
    if (scene.dialogue.length >= 2) return
    const lastLine = scene.dialogue[scene.dialogue.length - 1]
    const nextStart = lastLine ? Math.min(10, Math.round((lastLine.end + 0.5) * 10) / 10) : 0
    const nextEnd = Math.min(10, Math.round((nextStart + 3.0) * 10) / 10)

    const newLine: DialogueLine = {
      speaker:
        scene.characterIds[0] && charMap.get(scene.characterIds[0])
          ? charMap.get(scene.characterIds[0])!.name
          : "Người nói",
      text: "",
      start: nextStart,
      end: nextEnd,
    }

    onChange({
      ...scene,
      dialogue: [...scene.dialogue, newLine],
    })
  }

  function handleUpdateDialogue(
    lineIndex: number,
    field: keyof DialogueLine,
    value: string | number
  ) {
    const next = [...scene.dialogue]
    next[lineIndex] = { ...next[lineIndex], [field]: value }
    onChange({ ...scene, dialogue: next })
  }

  function handleRemoveDialogue(lineIndex: number) {
    const next = scene.dialogue.filter((_, idx) => idx !== lineIndex)
    onChange({ ...scene, dialogue: next })
  }

  async function handleCopyPrompt() {
    try {
      await navigator.clipboard.writeText(computedPrompt)
      setCopiedPrompt(true)
      setTimeout(() => setCopiedPrompt(false), 1500)
    } catch {
      // fallback
    }
  }

  const selectedCharacters = scene.characterIds
    .map((id) => charMap.get(id))
    .filter(Boolean) as LibraryItemView[]

  const currentSetting = scene.settingId ? settingMap.get(scene.settingId) : null

  const unusedCharacters = availableCharacters.filter(
    (c) => !scene.characterIds.includes(c.id)
  )

  return (
    <Card
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={cn(
        "group relative gap-0 py-0 transition-all duration-150 border-border bg-card",
        isDragging && "opacity-40 scale-[0.99] border-dashed border-primary ring-2 ring-primary/20",
        scene.needsFix && "border-amber-500/50 dark:border-amber-500/40"
      )}
    >
      <CardHeader className="py-2.5 px-4 border-b border-border/60 bg-muted/20 flex flex-row items-center justify-between space-y-0 gap-2">
        <div className="flex items-center gap-2">
          {/* Drag handle */}
          <div
            title={isVi ? "Kéo để đổi vị trí" : "Drag to reorder"}
            className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground p-1 -ml-1 rounded"
          >
            <GripVertical className="h-4 w-4" />
          </div>

          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary tabular-nums">
            {index + 1}
          </span>
          <span className="font-semibold text-sm">
            {isVi ? `Cảnh ${index + 1}` : `Scene ${index + 1}`}
          </span>

          {scene.needsFix && (
            <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300 border border-amber-500/30">
              <AlertTriangle className="h-3 w-3" />
              {isVi ? "Cần sửa" : "Needs fix"}
            </span>
          )}
        </div>

        {/* Up / Down / Delete actions */}
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onMoveUp}
            disabled={index === 0}
            title={isVi ? "Di chuyển lên" : "Move up"}
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onMoveDown}
            disabled={index === totalScenes - 1}
            title={isVi ? "Di chuyển xuống" : "Move down"}
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onDelete}
            title={isVi ? "Xóa cảnh này" : "Delete scene"}
            className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-4 space-y-4">
        {/* Action description */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs">
            <Label className="text-xs font-medium">
              {isVi ? "Hành động / Mô tả cảnh" : "Action / Scene description"}
              <span className="text-destructive ml-0.5">*</span>
            </Label>
            <span
              className={cn(
                "text-[11px]",
                scene.action.length > 1000
                  ? "text-destructive font-semibold"
                  : "text-muted-foreground"
              )}
            >
              {scene.action.length} / 1000
            </span>
          </div>
          <textarea
            value={scene.action}
            onChange={(e) => handleActionChange(e.target.value)}
            rows={3}
            placeholder={
              isVi
                ? "Mô tả chi tiết những gì diễn ra trong clip 10 giây..."
                : "Describe in detail what happens in this 10-second clip..."
            }
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y min-h-[72px]"
          />
        </div>

        {/* Characters & Setting grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Characters */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-medium flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-muted-foreground" />
                {isVi ? "Nhân vật (tối đa 6)" : "Characters (max 6)"}
              </Label>
              <span className="text-[11px] text-muted-foreground">
                {selectedCharacters.length} / 6
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 min-h-[36px] items-center p-1.5 rounded-md border border-input bg-muted/10">
              {selectedCharacters.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1 rounded-full bg-secondary/80 pl-1 pr-2 py-0.5 text-xs font-medium text-secondary-foreground border border-border"
                >
                  {c.imageAssetId ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/studio/assets/${c.imageAssetId}`}
                      alt={c.name}
                      className="h-4 w-4 rounded-full object-cover"
                    />
                  ) : (
                    <User className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                  <span>{c.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveCharacter(c.id)}
                    className="ml-0.5 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted p-0.5"
                    title={isVi ? "Bỏ nhân vật" : "Remove"}
                  >
                    ×
                  </button>
                </span>
              ))}

              {selectedCharacters.length < 6 && unusedCharacters.length > 0 && (
                <div className="relative inline-block">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCharacterMenuOpen((prev) => !prev)}
                    className="h-6 px-2 text-xs rounded-full"
                  >
                    <Plus className="mr-1 h-3 w-3" />
                    {isVi ? "Thêm" : "Add"}
                  </Button>

                  {isCharacterMenuOpen && (
                    <div className="absolute left-0 mt-1 z-30 w-48 rounded-md border bg-popover p-1 shadow-md text-popover-foreground">
                      <div className="max-h-40 overflow-y-auto">
                        {unusedCharacters.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleAddCharacter(c.id)}
                            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs text-left hover:bg-accent hover:text-accent-foreground"
                          >
                            {c.imageAssetId ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={`/api/studio/assets/${c.imageAssetId}`}
                                alt={c.name}
                                className="h-4 w-4 rounded-full object-cover"
                              />
                            ) : (
                              <User className="h-3.5 w-3.5 text-muted-foreground" />
                            )}
                            <span className="truncate">{c.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {selectedCharacters.length === 0 && (
                <span className="text-xs text-muted-foreground italic px-1">
                  {isVi ? "Không có nhân vật" : "No characters selected"}
                </span>
              )}
            </div>
          </div>

          {/* Setting */}
          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
              {isVi ? "Bối cảnh" : "Setting"}
            </Label>

            <div className="flex items-center gap-2">
              <select
                value={scene.settingId ?? ""}
                onChange={(e) =>
                  handleSettingChange(e.target.value === "" ? null : e.target.value)
                }
                className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">
                  {isVi ? "-- Không chọn bối cảnh --" : "-- No setting --"}
                </option>
                {availableSettings.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.slug})
                  </option>
                ))}
              </select>

              {currentSetting?.imageAssetId && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/studio/assets/${currentSetting.imageAssetId}`}
                  alt={currentSetting.name}
                  className="h-9 w-9 rounded-md object-cover border border-border shrink-0"
                  title={currentSetting.name}
                />
              )}
            </div>
          </div>
        </div>

        {/* Dialogue Lines (0 - 2) */}
        <div className="space-y-2.5 pt-1 border-t border-border/40">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium">
              {isVi
                ? `Lời thoại (${scene.dialogue.length}/2 câu)`
                : `Dialogue (${scene.dialogue.length}/2 lines)`}
            </Label>

            {scene.dialogue.length < 2 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddDialogue}
                className="h-6 px-2 text-xs"
              >
                <Plus className="mr-1 h-3 w-3" />
                {isVi ? "Thêm câu thoại" : "Add dialogue"}
              </Button>
            )}
          </div>

          {scene.dialogue.length > 0 ? (
            <div className="space-y-2">
              {scene.dialogue.map((line, lIdx) => (
                <div
                  key={lIdx}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-border/70 bg-muted/20 p-2.5 sm:grid-cols-12 sm:items-center"
                >
                  {/* Speaker */}
                  <div className="sm:col-span-3">
                    <Input
                      value={line.speaker}
                      onChange={(e) =>
                        handleUpdateDialogue(lIdx, "speaker", e.target.value)
                      }
                      placeholder={isVi ? "Người nói" : "Speaker"}
                      className="h-8 text-xs font-medium"
                    />
                  </div>

                  {/* Text */}
                  <div className="sm:col-span-5">
                    <Input
                      value={line.text}
                      onChange={(e) =>
                        handleUpdateDialogue(lIdx, "text", e.target.value)
                      }
                      placeholder={isVi ? "Nội dung nói..." : "Dialogue line..."}
                      className="h-8 text-xs"
                    />
                  </div>

                  {/* Start / End time + Delete line */}
                  <div className="flex items-center justify-between gap-1.5 sm:col-span-4 sm:justify-end">
                    <div className="flex items-center gap-1 text-xs">
                      <span className="text-[11px] text-muted-foreground sm:hidden">
                        {isVi ? "Giây:" : "Time:"}
                      </span>
                      <Input
                        type="number"
                        step="0.1"
                        min="0"
                        max="10"
                        value={Number.isNaN(line.start) ? "" : line.start}
                        onChange={(e) =>
                          handleUpdateDialogue(
                            lIdx,
                            "start",
                            parseFloat(e.target.value) || 0
                          )
                        }
                        className="h-8 w-16 text-center text-xs tabular-nums"
                      />
                      <span className="text-muted-foreground">→</span>
                      <Input
                        type="number"
                        step="0.1"
                        min="0"
                        max="10"
                        value={Number.isNaN(line.end) ? "" : line.end}
                        onChange={(e) =>
                          handleUpdateDialogue(
                            lIdx,
                            "end",
                            parseFloat(e.target.value) || 0
                          )
                        }
                        className="h-8 w-16 text-center text-xs tabular-nums"
                      />
                      <span className="text-[11px] text-muted-foreground">s</span>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveDialogue(lIdx)}
                      title={isVi ? "Xóa câu thoại" : "Delete dialogue line"}
                      className="h-8 w-8 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground italic">
              {isVi
                ? "Không có thoại trong cảnh này (cảnh hành động/im lặng)."
                : "No dialogue in this scene (silent or ambient sound only)."}
            </p>
          )}

          {/* Dialogue validation warning */}
          {!dialogueValidation.ok && (
            <div className="flex items-center gap-2 rounded-md bg-destructive/10 border border-destructive/20 p-2 text-xs text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {dialogueValidation.reason === "RANGE" &&
                  (isVi
                    ? "Mốc giây thoại phải trong khoảng 0 - 10 giây (tối đa 1 chữ số thập phân)."
                    : "Dialogue times must be between 0 and 10s (max 1 decimal digit).")}
                {dialogueValidation.reason === "ORDER" &&
                  (isVi
                    ? "Mốc kết thúc thoại phải lớn hơn mốc bắt đầu."
                    : "Dialogue end time must be greater than start time.")}
                {dialogueValidation.reason === "OVERLAP" &&
                  (isVi
                    ? "Các câu thoại không được chồng lấn thời gian lên nhau."
                    : "Dialogue lines cannot overlap in time.")}
              </span>
            </div>
          )}
        </div>

        {/* Real-time Muse Prompt Preview */}
        <div className="space-y-1.5 pt-2 border-t border-border/40">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted-foreground">
              {isVi ? "Prompt sẽ gửi Muse (xem trước):" : "Muse prompt preview:"}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleCopyPrompt}
              className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
            >
              {copiedPrompt ? (
                <>
                  <Check className="mr-1 h-3 w-3 text-emerald-500" />
                  {isVi ? "Đã chép" : "Copied"}
                </>
              ) : (
                <>
                  <Copy className="mr-1 h-3 w-3" />
                  {isVi ? "Chép prompt" : "Copy prompt"}
                </>
              )}
            </Button>
          </div>

          <div className="rounded-md border border-border/80 bg-muted/40 p-2.5 font-mono text-xs text-foreground/80 leading-relaxed break-words select-all">
            {computedPrompt || (
              <span className="text-muted-foreground italic">
                {isVi ? "(Nhập hành động để xem prompt)" : "(Enter action to preview prompt)"}
              </span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
