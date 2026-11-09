"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Plus,
  Save,
  Send,
  Sparkles,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { LibraryItemView } from "@/modules/studio/library"
import {
  rewriteScript,
  saveScenes,
  type SaveScenesResult,
} from "@/modules/studio/scene-actions"
import { validateDialogue } from "@/modules/studio/script-schema"
import type { VideoForUser } from "@/modules/studio/videos"
import { SceneCard, type SceneCardData } from "./scene-card"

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

  // Initialize state from props (React 19 compliant, reset controlled by parent key)
  const [scenes, setScenes] = useState<SceneCardData[]>(() =>
    video.scenes.map((s, idx) => ({
      id: s.id,
      position: idx,
      action: s.action,
      characterIds: s.characterIds,
      settingId: s.settingId,
      dialogue: s.dialogue,
      needsFix: s.needsFix,
    }))
  )

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [saveStatus, setSaveStatus] = useState<
    | { type: "success"; message: string }
    | { type: "error"; message: string }
    | null
  >(null)
  const [isConfirmingRewrite, setIsConfirmingRewrite] = useState(false)
  const [isSaving, startSaveTransition] = useTransition()
  const [isRewriting, startRewriteTransition] = useTransition()

  // Drag and drop handlers
  function handleDragStart(index: number) {
    setDraggedIndex(index)
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault()
  }

  function handleDrop(dropIndex: number) {
    if (draggedIndex === null || draggedIndex === dropIndex) {
      setDraggedIndex(null)
      return
    }

    const next = [...scenes]
    const [moved] = next.splice(draggedIndex, 1)
    next.splice(dropIndex, 0, moved)

    const reindexed = next.map((s, idx) => ({ ...s, position: idx }))
    setScenes(reindexed)
    setDraggedIndex(null)
  }

  function handleDragEnd() {
    setDraggedIndex(null)
  }

  // Move Up / Move Down handlers
  function handleMoveUp(index: number) {
    if (index === 0) return
    const next = [...scenes]
    const temp = next[index - 1]
    next[index - 1] = next[index]
    next[index] = temp
    setScenes(next.map((s, idx) => ({ ...s, position: idx })))
  }

  function handleMoveDown(index: number) {
    if (index === scenes.length - 1) return
    const next = [...scenes]
    const temp = next[index + 1]
    next[index + 1] = next[index]
    next[index] = temp
    setScenes(next.map((s, idx) => ({ ...s, position: idx })))
  }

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
      action: "",
      characterIds: [],
      settingId: null,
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

      const dRes = validateDialogue(sc.dialogue)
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
      const res: SaveScenesResult = await saveScenes(video.id, scenes)
      if (res.ok) {
        setSaveStatus({
          type: "success",
          message: isVi
            ? "Đã lưu kịch bản phân cảnh thành công!"
            : "Scenes saved successfully!",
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
      const res = await rewriteScript(video.id)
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

  return (
    <div className="space-y-6">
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
                    <span className="font-medium">
                      {isVi ? `Cảnh ${issue.scene + 1}: ` : `Scene ${issue.scene + 1}: `}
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
                        {isVi
                          ? `Bỏ câu thoại #${issue.dialogue + 1} do sai mốc giây (${issue.reason})`
                          : `Omitted dialogue line #${issue.dialogue + 1} due to timing issue (${issue.reason})`}
                      </span>
                    )}
                    {!issue.unknown && issue.dialogue === undefined && issue.reason && (
                      <span>{issue.reason}</span>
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
                  ? "Toàn bộ cảnh và các chỉnh sửa hiện tại sẽ bị ghi đè bằng kịch bản mới từ AI. Hành động này không thể hoàn tác."
                  : "All current scenes and manual edits will be overwritten by the new AI script. This action cannot be undone."}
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
            totalScenes={scenes.length}
            locale={locale}
            availableCharacters={characters}
            availableSettings={settings}
            videoLanguage={video.language === "en" ? "en" : "vi"}
            videoStyle={video.style}
            videoAspect={video.aspect === "9:16" ? "9:16" : "16:9"}
            isDragging={draggedIndex === idx}
            onChange={(updated) => handleSceneChange(idx, updated)}
            onDelete={() => handleDeleteScene(idx)}
            onMoveUp={() => handleMoveUp(idx)}
            onMoveDown={() => handleMoveDown(idx)}
            onDragStart={() => handleDragStart(idx)}
            onDragOver={handleDragOver}
            onDrop={() => handleDrop(idx)}
            onDragEnd={handleDragEnd}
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

      {/* Sticky Bottom Action Toolbar */}
      <div className="sticky bottom-4 z-20 rounded-xl border border-border bg-card/95 p-3.5 shadow-lg backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {isVi
              ? `Tổng cộng: ${scenes.length} cảnh (ước tính ${scenes.length * 10}s)`
              : `Total: ${scenes.length} scenes (~${scenes.length * 10}s)`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
    </div>
  )
}
