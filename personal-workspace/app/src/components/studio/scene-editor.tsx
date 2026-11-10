"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileCode2,
  ImageIcon,
  Info,
  Loader2,
  Plus,
  Save,
  Send,
  Sparkles,
  Users,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { formatTargetDuration } from "@/modules/studio/duration"
import type { LibraryItemView } from "@/modules/studio/library"
import {
  rewriteScript,
  saveScenes,
  updateVideoCast,
  type SaveScenesResult,
} from "@/modules/studio/scene-actions"
import { validateDialogue } from "@/modules/studio/script-schema"
import type { VideoForUser } from "@/modules/studio/videos"
import {
  CharacterPickerDialog,
  LibraryAvatar,
  LibraryItemDetailDialog,
  SettingPickerDialog,
} from "./library-picker-dialog"
import { SceneCard, type SceneCardData } from "./scene-card"
import { ScriptJsonDialog } from "./script-json-dialog"

export interface SceneEditorProps {
  video: VideoForUser
  characters: LibraryItemView[]
  settings: LibraryItemView[]
  locale: Locale
}

export function SceneEditor({
  video,
  characters,
  settings,
  locale,
}: SceneEditorProps) {
  const router = useRouter()
  const isVi = locale === "vi"

  // Maps for quick lookup
  const charMap = useMemo(
    () => new Map(characters.map((c) => [c.id, c])),
    [characters]
  )
  const settingMap = useMemo(
    () => new Map(settings.map((s) => [s.id, s])),
    [settings]
  )

  // Initialize state from props (React 19 compliant, reset controlled by parent key)
  const [scenes, setScenes] = useState<SceneCardData[]>(() =>
    video.scenes.map((s, idx) => ({
      id: s.id,
      position: idx,
      duration: (s.duration as 5 | 10 | 15) ?? 10,
      action: s.action,
      characterIds: s.characterIds,
      settingId: s.settingId,
      dialogue: s.dialogue,
      needsFix: s.needsFix,
    }))
  )

  // Video-level characters & settings (chosen cast for consistency)
  const [videoCharIds, setVideoCharIds] = useState<string[]>(() => {
    if (video.characterIds && video.characterIds.length > 0) {
      return video.characterIds
    }
    // Fallback: collect distinct characters across all scenes
    return Array.from(new Set(video.scenes.flatMap((s) => s.characterIds)))
  })

  const [videoSettingIds, setVideoSettingIds] = useState<string[]>(() => {
    if (video.settingIds && video.settingIds.length > 0) {
      return video.settingIds
    }
    return Array.from(
      new Set(video.scenes.map((s) => s.settingId).filter(Boolean) as string[])
    )
  })

  const [saveStatus, setSaveStatus] = useState<
    | { type: "success"; message: string }
    | { type: "error"; message: string }
    | null
  >(null)
  const [isConfirmingRewrite, setIsConfirmingRewrite] = useState(false)
  const [showJsonDialog, setShowJsonDialog] = useState(false)
  const [showVideoCastPicker, setShowVideoCastPicker] = useState(false)
  const [showVideoSettingPicker, setShowVideoSettingPicker] = useState(false)
  const [detailItem, setDetailItem] = useState<LibraryItemView | null>(null)
  const [isSaving, startSaveTransition] = useTransition()
  const [isRewriting, startRewriteTransition] = useTransition()

  // Scene update / add / delete
  function handleSceneChange(index: number, updated: SceneCardData) {
    const next = [...scenes]
    next[index] = updated
    setScenes(next)
  }

  function handleAddScene() {
    if (scenes.length >= 30) return
    const newScene: SceneCardData = {
      position: scenes.length,
      duration: 10,
      action: "",
      characterIds: videoCharIds.slice(0, 3), // default to first 3 video cast members
      settingId: videoSettingIds[0] ?? null,
      dialogue: [],
    }
    setScenes([...scenes, newScene])
  }

  function handleDeleteScene(index: number) {
    if (scenes.length <= 1) {
      setSaveStatus({
        type: "error",
        message: isVi
          ? "Video phải có ít nhất 1 cảnh."
          : "Video must have at least 1 scene.",
      })
      return
    }
    const next = scenes.filter((_, idx) => idx !== index)
    setScenes(next.map((s, idx) => ({ ...s, position: idx })))
  }

  // Save scenes
  async function handleSave() {
    setSaveStatus(null)

    if (scenes.length === 0 || scenes.length > 30) {
      setSaveStatus({
        type: "error",
        message: isVi
          ? "Số lượng cảnh phải từ 1 đến 30."
          : "Number of scenes must be between 1 and 30.",
      })
      return
    }

    // Client-side pre-validation
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i]
      if (!sc.action.trim()) {
        setSaveStatus({
          type: "error",
          message: isVi
            ? `Cảnh ${i + 1}: Hành động không được để trống.`
            : `Scene ${i + 1}: Action cannot be empty.`,
        })
        return
      }

      const dRes = validateDialogue(sc.dialogue, sc.duration ?? 10)
      if (!dRes.ok) {
        setSaveStatus({
          type: "error",
          message: isVi
            ? `Cảnh ${i + 1}: Lời thoại chưa hợp lệ (${dRes.reason}). Vui lòng kiểm tra lại mốc giây.`
            : `Scene ${i + 1}: Invalid dialogue timing (${dRes.reason}). Please verify timestamps.`,
        })
        return
      }
    }

    startSaveTransition(async () => {
      // 1. Save scenes
      const res: SaveScenesResult = await saveScenes(video.id, scenes)
      // 2. Also update video cast
      await updateVideoCast(video.id, videoCharIds, videoSettingIds)

      if (res.ok) {
        setSaveStatus({
          type: "success",
          message: isVi
            ? "Đã lưu kịch bản phân cảnh và dàn nhân vật thành công!"
            : "Scenes and video cast saved successfully!",
        })
        router.refresh()
      } else {
        if (res.code === "INVALID") {
          setSaveStatus({
            type: "error",
            message: isVi
              ? `Lỗi ở cảnh ${res.scene + 1} (${res.field}${res.reason ? `: ${res.reason}` : ""}).`
              : `Error in scene ${res.scene + 1} (${res.field}${res.reason ? `: ${res.reason}` : ""}).`,
          })
        } else if (res.code === "INVALID_STATUS") {
          setSaveStatus({
            type: "error",
            message: isVi
              ? "Trạng thái video không cho phép chỉnh sửa cảnh."
              : "Current video status does not allow scene editing.",
          })
        } else {
          setSaveStatus({
            type: "error",
            message: isVi
              ? "Không thể lưu cảnh. Vui lòng thử lại."
              : "Failed to save scenes. Please retry.",
          })
        }
      }
    })
  }

  // Rewrite with AI
  async function handleRewriteConfirm() {
    setSaveStatus(null)
    setIsConfirmingRewrite(false)

    startRewriteTransition(async () => {
      const res = await rewriteScript(video.id, {
        characterIds: videoCharIds,
        settingIds: videoSettingIds,
      })
      if (res.ok) {
        router.refresh()
      } else {
        if (res.code === "NO_AI_KEY") {
          setSaveStatus({
            type: "error",
            message: isVi
              ? "Chưa cấu hình API key. Hãy vào Cài đặt để thêm key."
              : "No AI key configured. Please visit Settings.",
          })
        } else if (res.code === "BUSY") {
          setSaveStatus({
            type: "error",
            message: isVi
              ? "Đang có tác vụ AI đang chạy cho video này."
              : "An AI generation job is already running for this video.",
          })
        } else {
          setSaveStatus({
            type: "error",
            message: isVi
              ? "Không thể khởi động viết lại kịch bản."
              : "Failed to restart AI script generation.",
          })
        }
      }
    })
  }

  const scriptIssues = video.scriptIssues ?? []
  const selectedVideoChars = videoCharIds
    .map((id) => charMap.get(id))
    .filter(Boolean) as LibraryItemView[]
  const selectedVideoSettings = videoSettingIds
    .map((id) => settingMap.get(id))
    .filter(Boolean) as LibraryItemView[]

  const totalCalculatedDuration = scenes.reduce(
    (acc, s) => acc + (s.duration ?? 10),
    0
  )

  return (
    <div className="space-y-6">
      {/* Video cast & settings: compact thumbnails, click for details */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold">
              {isVi ? "Nhân vật" : "Cast"}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedVideoChars.map((c) => (
                <LibraryAvatar
                  key={c.id}
                  item={c}
                  onClick={() => setDetailItem(c)}
                />
              ))}
              <button
                type="button"
                onClick={() => setShowVideoCastPicker(true)}
                title={isVi ? "Chọn nhân vật chính" : "Pick cast"}
                aria-label={isVi ? "Chọn nhân vật chính" : "Pick cast"}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold">
              {isVi ? "Bối cảnh" : "Setting"}
            </span>
            {selectedVideoSettings.map((st) => (
              <LibraryAvatar
                key={st.id}
                item={st}
                onClick={() => setDetailItem(st)}
              />
            ))}
            {selectedVideoSettings.length === 0 && (
              <button
                type="button"
                onClick={() => setShowVideoSettingPicker(true)}
                title={isVi ? "Chọn bối cảnh chính" : "Pick setting"}
                aria-label={isVi ? "Chọn bối cảnh chính" : "Pick setting"}
                className="flex h-10 w-16 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Script Issues Banner */}
      {scriptIssues.length > 0 && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-100">
          <div className="flex items-start gap-2.5">
            <Info className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold">
                {isVi
                  ? "Lưu ý từ AI khi tạo kịch bản tự động:"
                  : "Notes from AI automated script generation:"}
              </p>
              <ul className="list-disc list-inside space-y-0.5 text-xs text-amber-800 dark:text-amber-200">
                {scriptIssues.map((issue, idx) => (
                  <li key={idx}>
                    {issue.total !== undefined ? (
                      <span>
                        {isVi
                          ? `Tổng thời lượng ${formatTargetDuration(issue.total)}, mục tiêu ${formatTargetDuration(issue.target ?? 0)}. Thêm/bớt cảnh hoặc đổi thời lượng cảnh.`
                          : `Total length ${formatTargetDuration(issue.total)}, target ${formatTargetDuration(issue.target ?? 0)}. Add/remove scenes or change scene duration.`}
                      </span>
                    ) : (
                      <>
                        <span className="font-medium">
                          {isVi
                            ? `Cảnh ${issue.scene}: `
                            : `Scene ${issue.scene}: `}
                        </span>
                        {issue.unknown && issue.unknown.length > 0 && (
                          <span>
                            {isVi
                              ? `Bỏ các nhân vật/bối cảnh lạ không có trong thư viện (${issue.unknown.join(", ")})`
                              : `Omitted unknown characters/settings (${issue.unknown.join(", ")})`}
                          </span>
                        )}
                        {issue.dialogue !== undefined && (
                          <span>
                            {issue.reason === "TOO_LONG"
                              ? isVi
                                ? `Bỏ câu thoại #${issue.dialogue + 1} vì dài quá 200 ký tự`
                                : `Omitted dialogue line #${issue.dialogue + 1} longer than 200 characters`
                              : issue.reason === "TOO_MANY"
                              ? isVi
                                ? `Bỏ câu thoại #${issue.dialogue + 1} vì mỗi cảnh tối đa 2 câu`
                                : `Omitted dialogue line #${issue.dialogue + 1} max 2 lines per scene`
                              : isVi
                              ? `Bỏ câu thoại #${issue.dialogue + 1} do sai mốc giây (${issue.reason})`
                              : `Omitted dialogue line #${issue.dialogue + 1} due to timing issue (${issue.reason})`}
                          </span>
                        )}
                        {!issue.unknown &&
                          issue.dialogue === undefined &&
                          issue.reason && <span>{issue.reason}</span>}
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Save status notification */}
      {saveStatus && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-md p-3 text-sm font-medium border",
            saveStatus.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          )}
        >
          {saveStatus.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{saveStatus.message}</span>
        </div>
      )}

      {/* Confirmation box for AI rewrite */}
      {isConfirmingRewrite && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="font-semibold text-sm text-destructive">
                {isVi
                  ? "Xác nhận cho AI viết lại kịch bản?"
                  : "Confirm AI script regeneration?"}
              </h4>
              <p className="text-xs text-muted-foreground">
                {isVi
                  ? `AI sẽ phát triển lại các cảnh dựa theo ý tưởng, phong cách và ưu tiên dàn nhân vật (${selectedVideoChars.map((c) => c.name).join(", ") || "trong thư viện"}). Mọi chỉnh sửa thủ công hiện tại sẽ được thay thế.`
                  : "All current scenes will be rewritten by AI focusing on your selected cast. This action cannot be undone."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pl-7">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleRewriteConfirm}
              disabled={isRewriting}
              className="h-8 text-xs"
            >
              {isRewriting ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              )}
              {isVi ? "Đồng ý viết lại" : "Confirm rewrite"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsConfirmingRewrite(false)}
              disabled={isRewriting}
              className="h-8 text-xs"
            >
              {isVi ? "Hủy" : "Cancel"}
            </Button>
          </div>
        </div>
      )}

      {/* Scene cards list */}
      <div className="space-y-4">
        {scenes.map((scene, idx) => (
          <SceneCard
            key={scene.id ?? `scene-${idx}`}
            scene={scene}
            index={idx}
            locale={locale}
            availableCharacters={characters}
            availableSettings={settings}
            videoLanguage={video.language === "en" ? "en" : "vi"}
            videoStyle={video.style}
            videoAspect={video.aspect === "9:16" ? "9:16" : "16:9"}
            onChange={(updated) => handleSceneChange(idx, updated)}
            onDelete={() => handleDeleteScene(idx)}
          />
        ))}
      </div>

      {/* Add Scene Button */}
      {scenes.length < 30 && (
        <Button
          type="button"
          variant="outline"
          onClick={handleAddScene}
          className="w-full border-dashed py-5 text-muted-foreground hover:text-foreground"
        >
          <Plus className="mr-2 h-4 w-4" />
          {isVi
            ? `Thêm cảnh mới (${scenes.length}/30)`
            : `Add new scene (${scenes.length}/30)`}
        </Button>
      )}

      {/* Action Toolbar */}
      <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/95 p-3.5 shadow-lg backdrop-blur-md">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {isVi
              ? `Tổng cộng: ${scenes.length} cảnh (thời lượng ~${totalCalculatedDuration}s)`
              : `Total: ${scenes.length} scenes (~${totalCalculatedDuration}s)`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Requirement 6: Button show leaf-picnic.json */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowJsonDialog(true)}
            className="h-9 font-medium"
          >
            <FileCode2 className="mr-1.5 h-4 w-4 text-primary" />
            {isVi ? "Xem JSON Muse" : "View Muse JSON"}
          </Button>

          {/* Rewrite with AI */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsConfirmingRewrite(true)}
            disabled={isSaving || isRewriting}
            className="h-9"
          >
            {isRewriting ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="mr-1.5 h-3.5 w-3.5 text-amber-500" />
            )}
            {isVi ? "Cho AI viết lại" : "Rewrite with AI"}
          </Button>

          {/* Save scenes */}
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={handleSave}
            disabled={isSaving || isRewriting}
            className="h-9 px-4"
          >
            {isSaving ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-3.5 w-3.5" />
            )}
            {isVi ? "Lưu kịch bản" : "Save scenes"}
          </Button>

          {/* Send to Muse (Disabled, Part 2) */}
          <div className="relative group">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled
              className="h-9 opacity-60 cursor-not-allowed"
              title={isVi ? "Tính năng có ở phần 2" : "Available in Part 2"}
            >
              <Send className="mr-1.5 h-3.5 w-3.5" />
              {isVi ? "Gửi Muse" : "Send to Muse"}
              <span className="ml-1.5 rounded bg-muted px-1.5 py-0.2 text-[10px] font-semibold text-muted-foreground uppercase">
                {isVi ? "Phần 2" : "Part 2"}
              </span>
            </Button>
          </div>
        </div>
      </div>

      {/* Script JSON Viewer Modal (Requirement 6) */}
      <ScriptJsonDialog
        open={showJsonDialog}
        onOpenChange={setShowJsonDialog}
        video={video}
        scenes={scenes}
        characters={characters}
        settings={settings}
        locale={locale}
      />

      {/* Video-Level Character Picker (Requirement 1) */}
      <CharacterPickerDialog
        open={showVideoCastPicker}
        onOpenChange={setShowVideoCastPicker}
        characters={characters}
        selectedIds={videoCharIds}
        maxSelectable={6}
        onConfirm={setVideoCharIds}
        title={
          isVi
            ? "Chọn dàn nhân vật chính cho video"
            : "Select main cast for video"
        }
        description={
          isVi
            ? "Dàn nhân vật chính sẽ được AI ưu tiên sử dụng xuyên suốt các phân cảnh để đảm bảo tính nhất quán của kịch bản và hình ảnh."
            : "The main cast will be prioritized by AI across scenes to ensure consistent storyline and character appearance."
        }
        locale={locale}
      />

      {/* Video-Level Setting Picker (Requirement 1) */}
      <SettingPickerDialog
        open={showVideoSettingPicker}
        onOpenChange={setShowVideoSettingPicker}
        settings={settings}
        selectedId={videoSettingIds[0] ?? null}
        onConfirm={(id) => setVideoSettingIds(id ? [id] : [])}
        title={
          isVi
            ? "Chọn bối cảnh chính cho video"
            : "Select main setting for video"
        }
        description={
          isVi
            ? "Bối cảnh chính được chọn sẽ là không gian chủ đạo để AI phát triển cốt truyện."
            : "The main setting will serve as the primary environment for the AI script."
        }
        locale={locale}
      />

      <LibraryItemDetailDialog
        item={detailItem}
        onOpenChange={(open) => !open && setDetailItem(null)}
        onRemove={
          detailItem
            ? () => {
                const id = detailItem.id
                if (detailItem.kind === "setting") {
                  setVideoSettingIds((ids) => ids.filter((x) => x !== id))
                } else {
                  setVideoCharIds((ids) => ids.filter((x) => x !== id))
                }
              }
            : undefined
        }
        onChange={
          detailItem?.kind === "setting"
            ? () => setShowVideoSettingPicker(true)
            : () => setShowVideoCastPicker(true)
        }
        locale={locale}
      />
    </div>
  )
}
