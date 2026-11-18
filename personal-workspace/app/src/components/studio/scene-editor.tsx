"use client"

import { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronsDownUp,
  ChevronsUpDown,
  FileCode2,
  ImageIcon,
  Info,
  Loader2,
  Lock,
  Plus,
  Save,
  Send,
  Sparkles,
  UserCheck,
  Users,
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
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  sendToMuse,
  setVideoMuseAccount,
} from "@/modules/studio/clip-actions"
import { formatSendToMuseError } from "@/modules/studio/clips"
import { formatTargetDuration } from "@/modules/studio/duration"
import type { LibraryItemView } from "@/modules/studio/library"
import type { MuseAccountView } from "@/modules/studio/muse-accounts"
import {
  rewriteScript,
  saveScenes,
  updateVideoCast,
  type SaveScenesResult,
} from "@/modules/studio/scene-actions"
import { MAX_SCENES, validateDialogue } from "@/modules/studio/script-schema"
import type { VideoForUser } from "@/modules/studio/videos"
import {
  CharacterPickerDialog,
  LibraryAvatar,
  LibraryItemDetailDialog,
  SettingPickerDialog,
} from "./library-picker-dialog"
import { SceneAudioPlayer, type AudioCue } from "./philosophy/scene-audio-player"
import { SceneCard, type SceneCardData } from "./scene-card"
import { ScriptJsonDialog } from "./script-json-dialog"

export interface SceneEditorProps {
  video: VideoForUser
  characters: LibraryItemView[]
  settings: LibraryItemView[]
  accounts?: MuseAccountView[]
  locale: Locale
  /** Giọng đã đọc của từng cảnh (để nghe lại ngay trên thẻ cảnh). */
  audioScenes?: Array<{ id: string; audioAssetId: string | null; audioCues?: unknown; audioDurationMs?: number | null }>
}

export function SceneEditor({
  video,
  characters,
  settings,
  accounts = [],
  locale,
  audioScenes = [],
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

  // Active job status: locks editing operations when running
  const isJobActive =
    Boolean(video.activeJob) ||
    video.status === "generating_clips" ||
    video.status === "writing_script" ||
    video.latestJob?.status === "queued" ||
    video.latestJob?.status === "running"

  // Initialize scene state from props (React 19 compliant, reset controlled by parent key)
  const [scenes, setScenes] = useState<SceneCardData[]>(() =>
    video.scenes.map((s, idx) => ({
      id: s.id,
      position: idx,
      duration: s.duration ?? 10,
      action: s.action,
      characterIds: s.characterIds,
      settingId: s.settingId,
      dialogue: s.dialogue,
      continuity: s.continuity,
      transitionMode: s.transitionMode === "cut" ? "cut" : "continue",
      needsFix: s.needsFix,
      clips: s.clips,
      selectedClipId: s.selectedClipId,
      clipState: s.clipState,
    }))
  )

  // Video-level characters & settings (chosen cast for consistency)
  const [videoCharIds, setVideoCharIds] = useState<string[]>(() => {
    if (video.characterIds && video.characterIds.length > 0) {
      return video.characterIds
    }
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

  // Muse Account state
  const [currentMuseAccountId, setCurrentMuseAccountId] = useState<
    string | null
  >(video.museAccountId ?? null)

  const [saveStatus, setSaveStatus] = useState<
    | { type: "success"; message: string }
    | { type: "error"; message: string }
    | null
  >(null)

  const [isConfirmingRewrite, setIsConfirmingRewrite] = useState(false)
  const [showSendMuseConfirm, setShowSendMuseConfirm] = useState(false)
  const [showJsonDialog, setShowJsonDialog] = useState(false)
  const [showVideoCastPicker, setShowVideoCastPicker] = useState(false)
  const [showVideoSettingPicker, setShowVideoSettingPicker] = useState(false)
  const [detailItem, setDetailItem] = useState<LibraryItemView | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [selectedIdx, setSelectedIdx] = useState(0)
  // Xóa/đổi số cảnh có thể làm chỉ số cũ vượt giới hạn.
  const activeIdx = Math.max(0, Math.min(selectedIdx, scenes.length - 1))
  const setActiveScene = setSelectedIdx

  const [isSaving, startSaveTransition] = useTransition()
  const [isRewriting, startRewriteTransition] = useTransition()
  const [isChangingAccount, startAccountTransition] = useTransition()
  const [isSendingToMuse, startSendMuseTransition] = useTransition()

  // Scene update / add / delete
  function handleSceneChange(index: number, updated: SceneCardData) {
    if (isJobActive) return
    const next = [...scenes]
    next[index] = updated
    setScenes(next)
  }

  function handleAddScene() {
    if (isJobActive || scenes.length >= MAX_SCENES) return
    const newScene: SceneCardData = {
      position: scenes.length,
      duration: 10,
      action: "",
      characterIds: videoCharIds.slice(0, 3),
      settingId: videoSettingIds[0] ?? null,
      dialogue: [],
      continuity: null,
      transitionMode: "cut",
      clips: [],
      selectedClipId: null,
      clipState: "none",
    }
    setScenes([...scenes, newScene])
    setSelectedIdx(scenes.length)
  }

  function handleDeleteScene(index: number) {
    if (isJobActive) return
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

  // Check if there are unsaved changes
  const isDirty = useMemo(() => {
    if (scenes.length !== video.scenes.length) return true
    for (let i = 0; i < scenes.length; i++) {
      const cur = scenes[i]
      const orig = video.scenes[i]
      if (!orig) return true
      if (cur.action !== orig.action) return true
      if ((cur.duration ?? 10) !== (orig.duration ?? 10)) return true
      if (cur.settingId !== (orig.settingId ?? null)) return true
      if (
        JSON.stringify(cur.characterIds.slice().sort()) !==
        JSON.stringify(orig.characterIds.slice().sort())
      ) {
        return true
      }
      if (JSON.stringify(cur.dialogue) !== JSON.stringify(orig.dialogue)) {
        return true
      }
      if ((cur.transitionMode ?? "continue") !== (orig.transitionMode ?? "continue")) return true
      if ((cur.continuity ?? "") !== (orig.continuity ?? "")) {
        return true
      }
    }
    return false
  }, [scenes, video.scenes])

  // Count scenes needing clips (clipState !== "ok")
  const scenesToGenerateCount = useMemo(() => {
    return video.scenes.filter((s) => s.clipState !== "ok").length
  }, [video.scenes])

  const staleScenesCount = useMemo(
    () => video.scenes.filter((s) => s.clipState === "stale").length,
    [video.scenes]
  )

  // Check if video already has generated clips
  const hasClips = useMemo(() => {
    return video.scenes.some((s) => s.clips && s.clips.length > 0)
  }, [video.scenes])

  // Can send to Muse validation
  const canSendToMuse =
    (video.status === "awaiting_review" || video.status === "editing") &&
    !isDirty &&
    Boolean(currentMuseAccountId) &&
    !isJobActive &&
    scenesToGenerateCount > 0

  const sendToMuseDisabledReason = useMemo(() => {
    if (isJobActive) {
      return isVi
        ? "Đang có tác vụ xử lý trên video này."
        : "A background job is currently active for this video."
    }
    if (isDirty) {
      return isVi
        ? "Vui lòng lưu kịch bản trước khi gửi Muse."
        : "Please save scenes before sending to Muse."
    }
    if (!currentMuseAccountId) {
      return isVi
        ? "Chưa chọn tài khoản Muse cho video. Vui lòng chọn ở phía trên."
        : "Please select a Muse account for this video above."
    }
    if (video.status !== "awaiting_review" && video.status !== "editing") {
      return isVi
        ? "Chỉ gửi được khi ở trạng thái chờ duyệt hoặc chỉnh sửa."
        : "Only allowed in review or editing status."
    }
    if (scenesToGenerateCount === 0) {
      return isVi
        ? "Mọi cảnh đã có clip hoàn chỉnh."
        : "All scenes already have completed clips."
    }
    return undefined
  }, [isJobActive, isDirty, currentMuseAccountId, video.status, scenesToGenerateCount, isVi])

  // Handle changing Muse Account
  function handleMuseAccountChange(accountId: string) {
    if (isJobActive || isChangingAccount) return
    const targetId = accountId ? accountId : null
    setSaveStatus(null)

    startAccountTransition(async () => {
      const res = await setVideoMuseAccount(video.id, targetId)
      if (res.ok) {
        setCurrentMuseAccountId(targetId)
        setSaveStatus({
          type: "success",
          message: isVi
            ? targetId
              ? "Đã cập nhật tài khoản Muse cho video."
              : "Đã gỡ tài khoản Muse khỏi video."
            : targetId
              ? "Muse account updated for this video."
              : "Muse account unassigned from this video.",
        })
        router.refresh()
      } else {
        if (res.code === "BUSY") {
          setSaveStatus({
            type: "error",
            message: isVi
              ? "Video đang có tác vụ đang chạy, không thể đổi tài khoản."
              : "Video is currently busy, cannot change Muse account.",
          })
        } else {
          setSaveStatus({
            type: "error",
            message: isVi
              ? "Không thể cập nhật tài khoản Muse."
              : "Failed to update Muse account.",
          })
        }
      }
    })
  }

  // Handle Save Scenes
  async function handleSave() {
    if (isJobActive) return
    setSaveStatus(null)

    if (scenes.length === 0 || scenes.length > MAX_SCENES) {
      setSaveStatus({
        type: "error",
        message: isVi
          ? `Số lượng cảnh phải từ 1 đến ${MAX_SCENES}.`
          : `Number of scenes must be between 1 and ${MAX_SCENES}.`,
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
      const res: SaveScenesResult = await saveScenes(video.id, scenes)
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

  // Handle Send to Muse Confirm
  function handleSendToMuseConfirm() {
    setShowSendMuseConfirm(false)
    setSaveStatus(null)

    startSendMuseTransition(async () => {
      const res = await sendToMuse(video.id)
      if (res.ok) {
        setSaveStatus({
          type: "success",
          message: isVi
            ? "Đã xếp hàng tác vụ sinh clip Muse cho video!"
            : "Muse clip generation job queued for this video!",
        })
        router.refresh()
      } else {
        setSaveStatus({
          type: "error",
          message: formatSendToMuseError(res.code, locale),
        })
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
      {/* Lock banner if active background job */}
      {isJobActive && (
        <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 p-3.5 text-xs text-purple-900 dark:text-purple-200 flex items-center gap-2">
          <Lock className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0" />
          <span>
            {isVi
              ? "Đang có tác vụ xử lý trên máy chủ. Các thao tác chỉnh sửa kịch bản tạm thời bị khóa cho đến khi hoàn thành."
              : "A background job is currently running. Script editing operations are temporarily locked until completion."}
          </span>
        </div>
      )}

      {/* Video cast, settings & Muse Account: compact thumbnails, click for details */}
      <div className="rounded-xl border border-border bg-card p-3 sm:p-4 shadow-2xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          {/* Cast */}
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
                  size="sm"
                  showLabel
                  onClick={() => setDetailItem(c)}
                />
              ))}
              <button
                type="button"
                disabled={isJobActive}
                onClick={() => setShowVideoCastPicker(true)}
                title={isVi ? "Chọn nhân vật chính" : "Pick cast"}
                aria-label={isVi ? "Chọn nhân vật chính" : "Pick cast"}
                className={cn(
                  "flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary transition-colors",
                  isJobActive && "pointer-events-none opacity-50"
                )}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Setting */}
          <div className="flex flex-wrap items-center gap-2">
            <ImageIcon className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold">
              {isVi ? "Bối cảnh" : "Setting"}
            </span>
            {selectedVideoSettings.map((st) => (
              <LibraryAvatar
                key={st.id}
                item={st}
                size="sm"
                showLabel
                onClick={() => setDetailItem(st)}
              />
            ))}
            {selectedVideoSettings.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isJobActive}
                onClick={() => setShowVideoSettingPicker(true)}
                className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                {isVi ? "Đổi" : "Change"}
              </Button>
            ) : (
              <button
                type="button"
                disabled={isJobActive}
                onClick={() => setShowVideoSettingPicker(true)}
                title={isVi ? "Chọn bối cảnh chính" : "Pick setting"}
                aria-label={isVi ? "Chọn bối cảnh chính" : "Pick setting"}
                className={cn(
                  "flex h-9 w-14 sm:h-8 sm:w-12 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary transition-colors",
                  isJobActive && "pointer-events-none opacity-50"
                )}
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Muse Account Picker */}
          <div className="flex flex-wrap items-center gap-2 border-t sm:border-t-0 pt-2 sm:pt-0 w-full sm:w-auto">
            <UserCheck className="h-4 w-4 text-primary shrink-0" />
            <span className="text-sm font-semibold whitespace-nowrap">
              {isVi ? "Tài khoản Muse:" : "Muse Account:"}
            </span>

            {accounts.length > 0 ? (
              <div className="flex items-center gap-1.5">
                <select
                  value={currentMuseAccountId ?? ""}
                  onChange={(e) => handleMuseAccountChange(e.target.value)}
                  disabled={isJobActive || isChangingAccount}
                  className="flex h-9 rounded-lg border border-input bg-background px-3 py-1.5 text-xs shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <option value="">
                    {isVi
                      ? "-- Chưa gán tài khoản --"
                      : "-- No account selected --"}
                  </option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                      {acc.isDefault
                        ? isVi
                          ? " (Mặc định)"
                          : " (Default)"
                        : ""}
                      {acc.sessionState === "ok" ? " ✓" : ""}
                    </option>
                  ))}
                </select>
                {isChangingAccount && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                )}
              </div>
            ) : (
              <Link
                href="/youtube/settings"
                className="text-xs text-primary hover:underline"
              >
                {isVi ? "Thêm tài khoản trong Cài đặt" : "Add account in Settings"}
              </Link>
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
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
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

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 sm:p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {isVi
              ? `Tổng cộng: ${scenes.length} cảnh (thời lượng ~${totalCalculatedDuration}s)`
              : `Total: ${scenes.length} scenes (~${totalCalculatedDuration}s)`}
          </span>
          {isDirty && (
            <span className="inline-flex items-center rounded bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 border border-amber-500/30">
              {isVi ? "Chưa lưu" : "Unsaved changes"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* JSON Muse Dialog Button */}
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
            onClick={() => {
              if (hasClips) {
                setSaveStatus({
                  type: "error",
                  message: isVi
                    ? "Không thể viết lại toàn bộ kịch bản khi video đã có clip. Hãy tạo video mới hoặc chỉnh sửa từng cảnh."
                    : "Cannot rewrite the entire script when the video already has clips. Please create a new video or edit individual scenes.",
                })
                return
              }
              setIsConfirmingRewrite(true)
            }}
            disabled={isSaving || isRewriting || isJobActive || hasClips}
            title={
              hasClips
                ? isVi
                  ? "Video đã có clip, không thể viết lại toàn bộ kịch bản."
                  : "Video has clips, cannot rewrite entire script."
                : undefined
            }
            className="h-9 disabled:opacity-65"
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
            disabled={isSaving || isRewriting || isJobActive}
            className="h-9 px-4"
          >
            {isSaving ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-3.5 w-3.5" />
            )}
            {isVi ? "Lưu kịch bản" : "Save scenes"}
          </Button>

          {/* Send to Muse Button */}
          <div className="relative group">
            <Button
              type="button"
              variant={canSendToMuse ? "default" : "secondary"}
              size="sm"
              onClick={() => setShowSendMuseConfirm(true)}
              disabled={!canSendToMuse || isSendingToMuse}
              className={cn(
                "h-9 px-4 font-semibold",
                canSendToMuse
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90"
                  : "opacity-60 cursor-not-allowed"
              )}
              title={sendToMuseDisabledReason}
            >
              {isSendingToMuse ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-3.5 w-3.5" />
              )}
              {isVi ? "Gửi Muse" : "Send to Muse"}
            </Button>
          </div>
        </div>
      </div>

      {/* Scene view: collapsed = one panel with a scene dropdown, expanded = all cards */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="h-9"
          >
            {expanded ? (
              <ChevronsDownUp className="mr-1.5 h-4 w-4" />
            ) : (
              <ChevronsUpDown className="mr-1.5 h-4 w-4" />
            )}
            {expanded
              ? isVi ? "Thu gọn" : "Collapse"
              : isVi ? "Mở rộng tất cả cảnh" : "Expand all scenes"}
          </Button>
          {!expanded && scenes.length > 0 && (
            <select
              aria-label={isVi ? "Chọn cảnh" : "Select scene"}
              value={activeIdx}
              onChange={(e) => setActiveScene(Number(e.target.value))}
              className="h-9 min-w-0 max-w-full rounded-lg border border-input bg-background px-3 text-sm shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:[color-scheme:dark] [color-scheme:light]"
            >
              {scenes.map((sc, i) => (
                <option key={sc.id ?? `opt-${i}`} value={i}>
                  {`${isVi ? "Cảnh" : "Scene"} ${i + 1}: ${sc.action.slice(0, 50)}${sc.action.length > 50 ? "…" : ""}`}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="space-y-4">
          {scenes.map((scene, idx) =>
            expanded || idx === activeIdx ? (
              <div key={scene.id ?? `scene-${idx}`} className="space-y-2">
              <SceneCard
                key={scene.id ?? `scene-${idx}`}
                scene={scene}
                index={idx}
                locale={locale}
                availableCharacters={characters}
                availableSettings={settings}
                videoLanguage={video.language === "en" ? "en" : "vi"}
                videoStyle={video.style}
                noVoice={video.museNoVoice}
                videoAspect={video.aspect === "9:16" ? "9:16" : "16:9"}
                videoId={video.id}
                previousContinuity={idx > 0 ? scenes[idx - 1].continuity ?? null : null}
                disabled={isJobActive}
                isDirty={isDirty}
                onChange={(updated) => handleSceneChange(idx, updated)}
                onDelete={() => handleDeleteScene(idx)}
              />
              {(() => {
                const a = audioScenes.find((x) => x.id === scene.id)
                if (!a?.audioAssetId) return null
                return (
                  <SceneAudioPlayer
                    key={`${a.audioAssetId}-${a.audioDurationMs ?? 0}`}
                    src={`/api/studio/assets/${a.audioAssetId}`}
                    cues={Array.isArray(a.audioCues) ? (a.audioCues as AudioCue[]) : []}
                  />
                )
              })()}
              </div>
            ) : null
          )}
        </div>
      </div>

      {/* Add Scene Button */}
      {scenes.length < MAX_SCENES && (
        <Button
          type="button"
          variant="outline"
          disabled={isJobActive}
          onClick={handleAddScene}
          className={cn(
            "w-full border-dashed py-5 text-muted-foreground hover:text-foreground",
            isJobActive && "pointer-events-none opacity-50"
          )}
        >
          <Plus className="mr-2 h-4 w-4" />
          {isVi
            ? `Thêm cảnh mới (${scenes.length}/${MAX_SCENES})`
            : `Add new scene (${scenes.length}/${MAX_SCENES})`}
        </Button>
      )}

      {/* Confirmation Dialog for Send to Muse */}
      <Dialog open={showSendMuseConfirm} onOpenChange={setShowSendMuseConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="h-5 w-5 text-primary" />
              {isVi ? "Gửi kịch bản sang Muse" : "Send Script to Muse"}
            </DialogTitle>
            <DialogDescription className="text-sm pt-2 leading-relaxed">
              {isVi ? (
                <>
                  Xác nhận gửi{" "}
                  <strong className="text-foreground">
                    {scenesToGenerateCount}
                  </strong>{" "}
                  cảnh cần tạo clip cho Muse? Quá trình sinh clip sẽ được thực hiện
                  tự động trong nền trên máy chủ.
                  {staleScenesCount > 0 && (
                    <span className="block mt-1 text-xs text-amber-600 dark:text-amber-400">
                      {staleScenesCount} clip đã lỗi thời do prompt đổi và sẽ được tạo lại trên tài khoản Muse (tốn lượt tạo của tài khoản).
                    </span>
                  )}
                  {scenesToGenerateCount === 0 && (
                    <span className="block mt-1 text-muted-foreground text-xs">
                      (Tất cả các cảnh hiện tại đều đã có clip. Thao tác này sẽ tạo thêm phiên bản clip mới cho các cảnh.)
                    </span>
                  )}
                </>
              ) : (
                <>
                  Confirm sending{" "}
                  <strong className="text-foreground">
                    {scenesToGenerateCount}
                  </strong>{" "}
                  scenes needing clips to Muse? Video clip generation will run in
                  the background on the server.
                  {staleScenesCount > 0 && (
                    <span className="block mt-1 text-xs text-amber-600 dark:text-amber-400">
                      {staleScenesCount} clips are outdated because the prompt changed and will be regenerated on your Muse account (uses account credits).
                    </span>
                  )}
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowSendMuseConfirm(false)}
            >
              {isVi ? "Hủy" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleSendToMuseConfirm}
              disabled={isSendingToMuse || scenesToGenerateCount === 0}
            >
              {isSendingToMuse ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-3.5 w-3.5" />
              )}
              {isVi ? "Xác nhận gửi" : "Confirm & Send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Script JSON Viewer Modal */}
      <ScriptJsonDialog
        open={showJsonDialog}
        onOpenChange={setShowJsonDialog}
        video={video}
        scenes={scenes}
        characters={characters}
        settings={settings}
        locale={locale}
      />

      {/* Video-Level Character Picker */}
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

      {/* Video-Level Setting Picker */}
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
