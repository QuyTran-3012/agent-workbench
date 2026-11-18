"use client"
import { copyText } from "@/lib/copy-text"

import { useMemo, useState } from "react"
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Clock,
  Copy,
  ImageIcon,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { ClipView, SceneClipStatus } from "@/modules/studio/clips"
import type { LibraryItemView } from "@/modules/studio/library"
import { buildScenePrompt } from "@/modules/studio/prompt"
import {
  validateDialogue,
  type DialogueLine,
} from "@/modules/studio/script-schema"
import {
  CharacterPickerDialog,
  LibraryAvatar,
  LibraryItemDetailDialog,
  SettingPickerDialog,
} from "./library-picker-dialog"
import { SceneClips } from "./scene-clips"
import { SceneDialogueModal } from "./scene-dialogue-modal"
import { ScenePromptModal } from "./scene-prompt-modal"

export interface SceneCardData {
  id?: string
  position: number
  duration?: number
  action: string
  characterIds: string[]
  settingId: string | null
  dialogue: DialogueLine[]
  continuity?: string | null
  transitionMode?: "continue" | "cut"
  needsFix?: boolean
  clips?: ClipView[]
  selectedClipId?: string | null
  clipState?: SceneClipStatus
}

export interface SceneCardProps {
  scene: SceneCardData
  index: number
  locale: Locale
  availableCharacters: LibraryItemView[]
  availableSettings: LibraryItemView[]
  videoLanguage: "vi" | "en"
  videoStyle: string
  /** Muse "không tiếng nói": prompt xem trước phải khớp prompt server gửi đi. */
  noVoice?: boolean
  videoAspect: "16:9" | "9:16"
  videoId?: string
  /** continuity của cảnh liền trước, đưa vào prompt Muse của cảnh này. */
  previousContinuity?: string | null
  disabled?: boolean
  isDirty?: boolean
  onChange: (updated: SceneCardData) => void
  onDelete: () => void
}

export function SceneCard({
  scene,
  index,
  locale,
  availableCharacters,
  availableSettings,
  videoLanguage,
  videoStyle,
  noVoice = false,
  videoAspect,
  videoId,
  previousContinuity = null,
  disabled = false,
  isDirty = false,
  onChange,
  onDelete,
}: SceneCardProps) {
  const isVi = locale === "vi"
  const currentDuration = scene.duration ?? 10

  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [showPromptModal, setShowPromptModal] = useState(false)
  const [showDialogueModal, setShowDialogueModal] = useState(false)
  const [showCharacterPicker, setShowCharacterPicker] = useState(false)
  const [showSettingPicker, setShowSettingPicker] = useState(false)
  const [detailItem, setDetailItem] = useState<LibraryItemView | null>(null)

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
      duration: currentDuration,
      previousContinuity,
      noVoice,
      continuity: scene.continuity,
      transitionMode: scene.transitionMode,
    })
  }, [
    noVoice,
    scene.action,
    scene.continuity,
    scene.transitionMode,
    scene.characterIds,
    scene.settingId,
    scene.dialogue,
    charMap,
    settingMap,
    videoLanguage,
    videoStyle,
    videoAspect,
    currentDuration,
    previousContinuity,
  ])

  // Real-time dialogue validation on client
  const dialogueValidation = useMemo(() => {
    return validateDialogue(scene.dialogue, currentDuration)
  }, [scene.dialogue, currentDuration])

  function handleActionChange(val: string) {
    onChange({ ...scene, action: val })
  }

  function handleDurationChange(dur: number) {
    onChange({ ...scene, duration: dur })
  }

  function handleCharactersConfirm(characterIds: string[]) {
    onChange({ ...scene, characterIds })
  }

  function handleRemoveCharacter(charId: string) {
    onChange({
      ...scene,
      characterIds: scene.characterIds.filter((id) => id !== charId),
    })
  }

  function handleSettingConfirm(settingId: string | null) {
    onChange({ ...scene, settingId })
  }

  function handleDialogueConfirm(dialogue: DialogueLine[]) {
    onChange({ ...scene, dialogue })
  }

  async function handleCopyPrompt() {
    try {
      await copyText(computedPrompt)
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

  return (
    <>
      <Card
        className={cn(
          "group relative gap-0 py-0 transition-all duration-150 border-border bg-card",
          scene.needsFix && "border-amber-500/50 dark:border-amber-500/40"
        )}
      >
        <CardHeader className="py-2.5 px-3 sm:px-4 border-b border-border/60 bg-muted/20 flex flex-wrap items-center justify-between space-y-0 gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex h-6 items-center rounded-full bg-primary/10 px-2.5 text-xs font-semibold text-primary tabular-nums">
              {isVi ? `Cảnh ${index + 1}` : `Scene ${index + 1}`}
            </span>

            {/* Duration setting compact select: 5s - 15s */}
            <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-0.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Clock className="h-3 w-3" />
                <span className="hidden sm:inline">{isVi ? "Thời lượng:" : "Time:"}</span>
              </span>
              <div className="relative inline-flex items-center">
                <select
                  disabled={disabled}
                  value={currentDuration}
                  onChange={(e) => handleDurationChange(Number(e.target.value))}
                  aria-label={isVi ? "Thời lượng cảnh" : "Scene duration"}
                  className="h-6 appearance-none rounded border-0 bg-transparent pl-1 pr-5 text-xs font-mono font-semibold text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring dark:[color-scheme:dark] [color-scheme:light] cursor-pointer"
                >
                  {Array.from({ length: 11 }, (_, i) => i + 5).map((d) => (
                    <option key={d} value={d}>
                      {d}s
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-0.5 h-3 w-3 text-muted-foreground" />
              </div>
            </div>

            {scene.needsFix && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300 border border-amber-500/30">
                <AlertTriangle className="h-3 w-3" />
                {isVi ? "Cần sửa" : "Needs fix"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              onClick={onDelete}
              title={isVi ? "Xóa cảnh này" : "Delete scene"}
              aria-label={isVi ? "Xóa cảnh này" : "Delete scene"}
              className="h-9 w-9 sm:h-7 sm:w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-3 sm:p-4 space-y-3.5">
          {/* Action description */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-xs">
              <Label className="text-xs font-medium">
                {isVi ? "Hành động / Mô tả cảnh" : "Action / Scene description"}
                <span className="text-destructive ml-0.5">*</span>
              </Label>
              <span
                className={cn(
                  "text-[11px] font-mono",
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
              disabled={disabled}
              rows={3}
              placeholder={
                isVi
                  ? `Mô tả chi tiết những gì diễn ra trong clip ${currentDuration} giây...`
                  : `Describe in detail what happens in this ${currentDuration}-second clip...`
              }
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y min-h-[72px]"
            />
          </div>

          {/* Continuity note for the next scene */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">
              {isVi ? "Liên tục sang cảnh sau" : "Continuity into next scene"}
            </Label>
            <textarea
              value={scene.continuity ?? ""}
              onChange={(e) => onChange({ ...scene, continuity: e.target.value })}
              disabled={disabled}
              rows={2}
              maxLength={1000}
              placeholder={
                isVi
                  ? "Chi tiết cần giữ lại ở cảnh kế tiếp (tư thế, đạo cụ, ánh sáng...)"
                  : "What must carry into the next scene (pose, prop, lighting...)"
              }
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor={`transition-${index}`}>{isVi ? "Bắt đầu cảnh" : "Scene transition"}</Label>
            <select
              id={`transition-${index}`}
              value={scene.transitionMode ?? "continue"}
              disabled={disabled}
              onChange={(e) => onChange({ ...scene, transitionMode: e.target.value as "continue" | "cut" })}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm dark:[color-scheme:dark]"
            >
              <option value="continue">{isVi ? "Tiếp diễn cảnh trước" : "Continue previous scene"}</option>
              <option value="cut">{isVi ? "Cắt sang góc cảnh mới" : "Cut to a new shot"}</option>
            </select>
            <p className="text-xs text-muted-foreground">{index === 0
              ? (isVi ? "Cảnh đầu không dùng ảnh nối." : "The first scene has no continuity image.")
              : (isVi ? "Tiếp diễn dùng khung cuối nếu có; cắt cảnh chỉ giữ ảnh tham chiếu nhân vật và bối cảnh." : "Continue uses the previous final frame when available; cut keeps character and setting references.")}</p>
          </div>

          {/* Characters & setting: compact thumbnails, click for details */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Label className="text-xs font-medium flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-muted-foreground" />
                {isVi ? "Nhân vật" : "Characters"}
              </Label>
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedCharacters.map((c) => (
                  <LibraryAvatar
                    key={c.id}
                    item={c}
                    size="sm"
                    showLabel
                    onClick={() => setDetailItem(c)}
                  />
                ))}
                {selectedCharacters.length < 6 && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setShowCharacterPicker(true)}
                    title={isVi ? "Chọn nhân vật" : "Pick characters"}
                    aria-label={isVi ? "Chọn nhân vật" : "Pick characters"}
                    className={cn(
                      "flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary",
                      disabled && "pointer-events-none opacity-50"
                    )}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Label className="text-xs font-medium flex items-center gap-1.5">
                <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
                {isVi ? "Bối cảnh" : "Setting"}
              </Label>
              {currentSetting ? (
                <div className="flex items-center gap-1.5">
                  <LibraryAvatar
                    item={currentSetting}
                    size="sm"
                    showLabel
                    onClick={() => setDetailItem(currentSetting)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    onClick={() => setShowSettingPicker(true)}
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    {isVi ? "Đổi" : "Change"}
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setShowSettingPicker(true)}
                  title={isVi ? "Chọn bối cảnh" : "Pick setting"}
                  aria-label={isVi ? "Chọn bối cảnh" : "Pick setting"}
                  className={cn(
                    "flex h-9 w-12 sm:h-8 sm:w-12 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary",
                    disabled && "pointer-events-none opacity-50"
                  )}
                >
                  <Plus className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Dialogue Summary & Popup Review Button */}
          <div className="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-primary" />
                <span className="text-xs font-semibold">
                  {isVi
                    ? `Lời thoại (${scene.dialogue.length}/2 câu)`
                    : `Dialogue (${scene.dialogue.length}/2 lines)`}
                </span>

                {!dialogueValidation.ok && (
                  <span className="inline-flex items-center gap-1 rounded bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive border border-destructive/20">
                    <AlertTriangle className="h-3 w-3" />
                    {isVi ? "Lỗi mốc giây" : "Timing error"}
                  </span>
                )}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => setShowDialogueModal(true)}
                className="h-8 text-xs px-2.5"
              >
                <MessageSquare className="mr-1 h-3.5 w-3.5 text-primary" />
                {scene.dialogue.length === 0
                  ? isVi
                    ? "Thêm lời thoại"
                    : "Add dialogue"
                  : isVi
                    ? "Xem & Chỉnh sửa thoại"
                    : "Edit dialogue lines"}
              </Button>
            </div>

            {/* Quick Dialogue preview lines */}
            {scene.dialogue.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                {scene.dialogue.map((line, dIdx) => (
                  <div
                    key={dIdx}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-background/80 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-primary">
                        {line.speaker}:
                      </span>
                      <span className="italic truncate text-foreground/90">
                        &ldquo;{line.text || (isVi ? "(chưa có nội dung)" : "(empty)")}&rdquo;
                      </span>
                    </div>

                    <span className="font-mono text-[11px] text-muted-foreground font-medium shrink-0 bg-muted/60 px-2 py-0.5 rounded">
                      {line.start}s → {line.end}s
                    </span>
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
          </div>

          {/* Compact Muse Prompt bar with Popup review button */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/40">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-4 w-4 text-amber-500 shrink-0" />
              <span className="text-xs font-medium text-muted-foreground truncate">
                {isVi ? "Prompt Muse:" : "Muse Prompt:"}{" "}
                <span className="font-mono text-foreground/80">
                  {computedPrompt
                    ? `${computedPrompt.slice(0, 70)}...`
                    : isVi
                      ? "(Nhập hành động để tạo prompt)"
                      : "(Enter action to preview)"}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowPromptModal(true)}
                className="h-8 px-2.5 text-xs"
              >
                <Sparkles className="mr-1 h-3.5 w-3.5 text-amber-500" />
                {isVi ? "Xem Prompt Muse" : "View Muse Prompt"}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleCopyPrompt}
                className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="mr-1 h-3 w-3 text-emerald-500" />
                    {isVi ? "Đã chép" : "Copied"}
                  </>
                ) : (
                  <>
                    <Copy className="mr-1 h-3 w-3" />
                    {isVi ? "Chép" : "Copy"}
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Scene Clips Manager */}
          {videoId && scene.id && (
            <SceneClips
              sceneId={scene.id}
              videoId={videoId}
              clips={scene.clips ?? []}
              selectedClipId={scene.selectedClipId ?? null}
              clipState={scene.clipState ?? "none"}
              videoAspect={videoAspect}
              locale={locale}
              disabled={disabled}
              isDirty={isDirty}
            />
          )}
        </CardContent>
      </Card>

      {/* Popup 1: Scene Prompt Modal */}
      <ScenePromptModal
        open={showPromptModal}
        onOpenChange={setShowPromptModal}
        sceneNumber={index + 1}
        prompt={computedPrompt}
        duration={currentDuration}
        aspect={videoAspect}
        locale={locale}
      />

      {/* Popup 2: Scene Dialogue Modal */}
      <SceneDialogueModal
        open={showDialogueModal}
        onOpenChange={setShowDialogueModal}
        sceneNumber={index + 1}
        dialogue={scene.dialogue}
        duration={currentDuration}
        availableCharacters={availableCharacters}
        sceneCharacterIds={scene.characterIds}
        onChange={handleDialogueConfirm}
        locale={locale}
      />

      {/* Popup 3: Character Picker Dialog */}
      <CharacterPickerDialog
        open={showCharacterPicker}
        onOpenChange={setShowCharacterPicker}
        characters={availableCharacters}
        selectedIds={scene.characterIds}
        maxSelectable={6}
        onConfirm={handleCharactersConfirm}
        locale={locale}
      />

      {/* Popup 4: Setting Picker Dialog */}
      <SettingPickerDialog
        open={showSettingPicker}
        onOpenChange={setShowSettingPicker}
        settings={availableSettings}
        selectedId={scene.settingId}
        onConfirm={handleSettingConfirm}
        locale={locale}
      />

      <LibraryItemDetailDialog
        item={detailItem}
        onOpenChange={(open) => !open && setDetailItem(null)}
        onRemove={
          detailItem
            ? detailItem.kind === "setting"
              ? () => handleSettingConfirm(null)
              : () => handleRemoveCharacter(detailItem.id)
            : undefined
        }
        onChange={
          detailItem?.kind === "setting"
            ? () => setShowSettingPicker(true)
            : () => setShowCharacterPicker(true)
        }
        locale={locale}
      />
    </>
  )
}
