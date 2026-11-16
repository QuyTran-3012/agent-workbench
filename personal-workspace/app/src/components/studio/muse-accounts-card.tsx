"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Star,
  Trash2,
  Video,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { saveMuseSettings } from "@/modules/studio/ai-settings-actions"
import {
  addMuseAccount,
  checkMuseAccount,
  deleteMuseAccount,
  reloginMuseAccount,
  setDefaultMuseAccount,
} from "@/modules/studio/muse-account-actions"
import type { MuseAccountView } from "@/modules/studio/muse-accounts"

export interface MuseAccountsCardProps {
  accounts: MuseAccountView[]
  locale: Locale
  initialClipTimeoutSec?: number
  initialMuseBrowserHidden?: boolean
}

export function MuseAccountsCard({
  accounts,
  locale,
  initialClipTimeoutSec = 180,
  initialMuseBrowserHidden = true,
}: MuseAccountsCardProps) {
  const router = useRouter()
  const isVi = locale === "vi"

  const [timeoutSec, setTimeoutSec] = useState(String(initialClipTimeoutSec))
  const [browserHidden, setBrowserHidden] = useState(initialMuseBrowserHidden)
  const [timeoutPending, setTimeoutPending] = useState(false)
  const [timeoutSaved, setTimeoutSaved] = useState(false)
  const [timeoutError, setTimeoutError] = useState<string | null>(null)

  const [newName, setNewName] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [statusNotice, setStatusNotice] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  const [accountToDelete, setAccountToDelete] = useState<MuseAccountView | null>(
    null
  )

  const [isPending, startTransition] = useTransition()
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null)

  // Check if any account has pending jobs
  const hasPendingJob = accounts.some(
    (a) => a.pendingJob !== null || a.busy
  )
  const hasPendingLogin = accounts.some((a) => a.pendingJob === "login")
  const hadPendingJobRef = useRef(hasPendingJob)

  // Clear stale "queued" notice once the background job completes
  useEffect(() => {
    if (hadPendingJobRef.current && !hasPendingJob) {
      setStatusNotice(null)
    }
    hadPendingJobRef.current = hasPendingJob
  }, [hasPendingJob])

  // Auto-refresh every 1.5 seconds while pending jobs are active
  useEffect(() => {
    if (!hasPendingJob) return
    const timer = setInterval(() => {
      router.refresh()
    }, 1500)
    return () => clearInterval(timer)
  }, [hasPendingJob, router])

  function getErrorMessage(code: string): string {
    switch (code) {
      case "BUSY":
        return isVi
          ? "Tài khoản đang có tác vụ xử lý trên máy chủ. Vui lòng chờ."
          : "Account is currently busy with a background task. Please wait."
      case "DUPLICATE":
        return isVi
          ? "Tên tài khoản này đã tồn tại. Vui lòng chọn tên khác."
          : "An account with this name already exists. Please choose another name."
      case "INVALID":
        return isVi
          ? "Tên tài khoản không hợp lệ (từ 1 đến 40 ký tự)."
          : "Invalid account name (1 to 40 characters)."
      case "NOT_FOUND":
        return isVi ? "Không tìm thấy tài khoản." : "Account not found."
      case "FORBIDDEN":
        return isVi
          ? "Bạn không có quyền thực hiện thao tác này."
          : "You do not have permission to perform this action."
      default:
        return isVi
          ? "Đã xảy ra lỗi không xác định."
          : "An unexpected error occurred."
    }
  }

  // Handle Save Timeout
  async function handleSaveTimeout(e: React.FormEvent, hiddenOverride?: boolean) {
    e.preventDefault()
    setTimeoutSaved(false)
    const val = Number(timeoutSec)
    if (!Number.isInteger(val) || val < 60 || val > 900) {
      setTimeoutError(
        isVi
          ? "Thời gian chờ phải là số nguyên từ 60 đến 900 giây."
          : "Timeout must be an integer between 60 and 900 seconds."
      )
      return
    }
    setTimeoutError(null)
    setTimeoutPending(true)
    try {
      const res = await saveMuseSettings({
        clipTimeoutSec: val,
        museBrowserHidden: hiddenOverride ?? browserHidden,
      })
      if (res.ok) {
        setTimeoutSaved(true)
        router.refresh()
      } else {
        setTimeoutError(isVi ? "Không thể lưu cài đặt." : "Could not save settings.")
      }
    } finally {
      setTimeoutPending(false)
    }
  }

  // Handle Add Account
  function handleAddAccount(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)
    setStatusNotice(null)

    const trimmed = newName.trim()
    if (!trimmed || trimmed.length < 1 || trimmed.length > 40) {
      setFormError(
        isVi
          ? "Tên tài khoản phải từ 1 đến 40 ký tự."
          : "Account name must be between 1 and 40 characters."
      )
      return
    }

    startTransition(async () => {
      const res = await addMuseAccount({ name: trimmed })
      if (!res.ok) {
        setFormError(getErrorMessage(res.code))
      } else {
        setNewName("")
        setStatusNotice({
          type: "success",
          message: isVi
            ? "Đã thêm tài khoản và khởi động phiên đăng nhập."
            : "Account added and login session initiated.",
        })
        router.refresh()
      }
    })
  }

  // Handle Check Account
  function handleCheck(account: MuseAccountView) {
    setStatusNotice(null)
    setActiveAccountId(account.id)
    startTransition(async () => {
      try {
        const res = await checkMuseAccount(account.id)
        if (!res.ok) {
          setStatusNotice({
            type: "error",
            message: getErrorMessage(res.code),
          })
        } else {
          setStatusNotice({
            type: "success",
            message: isVi
              ? `Đang xếp hàng kiểm tra tài khoản "${account.name}".`
              : `Checking queued for account "${account.name}".`,
          })
          router.refresh()
        }
      } finally {
        setActiveAccountId(null)
      }
    })
  }

  // Handle Re-login Account
  function handleRelogin(account: MuseAccountView) {
    setStatusNotice(null)
    setActiveAccountId(account.id)
    startTransition(async () => {
      try {
        const res = await reloginMuseAccount(account.id)
        if (!res.ok) {
          setStatusNotice({
            type: "error",
            message: getErrorMessage(res.code),
          })
        } else {
          setStatusNotice({
            type: "success",
            message: isVi
              ? `Đã khởi động phiên đăng nhập lại cho "${account.name}".`
              : `Re-login initiated for "${account.name}".`,
          })
          router.refresh()
        }
      } finally {
        setActiveAccountId(null)
      }
    })
  }

  // Handle Set Default Account
  function handleSetDefault(account: MuseAccountView) {
    setStatusNotice(null)
    setActiveAccountId(account.id)
    startTransition(async () => {
      try {
        const res = await setDefaultMuseAccount(account.id)
        if (!res.ok) {
          setStatusNotice({
            type: "error",
            message: getErrorMessage(res.code),
          })
        } else {
          setStatusNotice({
            type: "success",
            message: isVi
              ? `Đã đặt "${account.name}" làm tài khoản mặc định.`
              : `Set "${account.name}" as default account.`,
          })
          router.refresh()
        }
      } finally {
        setActiveAccountId(null)
      }
    })
  }

  // Handle Delete Account
  function handleDeleteConfirm() {
    if (!accountToDelete) return
    const id = accountToDelete.id
    const name = accountToDelete.name
    setAccountToDelete(null)
    setStatusNotice(null)
    setActiveAccountId(id)

    startTransition(async () => {
      try {
        const res = await deleteMuseAccount(id)
        if (!res.ok) {
          setStatusNotice({
            type: "error",
            message: getErrorMessage(res.code),
          })
        } else {
          setStatusNotice({
            type: "success",
            message: isVi
              ? `Đã xóa tài khoản "${name}" và phiên đăng nhập trên máy chủ.`
              : `Deleted account "${name}" and session files on server.`,
          })
          router.refresh()
        }
      } finally {
        setActiveAccountId(null)
      }
    })
  }

  return (
    <>
      <Card className="border border-border bg-card shadow-xs">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg font-semibold flex items-center gap-2">
                <Video className="h-5 w-5 text-primary" />
                {isVi ? "Tài khoản & Cài đặt Muse" : "Muse Accounts & Settings"}
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-1">
                {isVi
                  ? "Quản lý các tài khoản Meta/Muse và thiết lập thông số tạo clip trên máy chủ."
                  : "Manage Meta/Muse accounts and configure clip generation parameters on the server."}
              </CardDescription>
            </div>

            {hasPendingJob && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {isVi ? "Đang xử lý ngầm…" : "Processing in background…"}
              </span>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Section: Clip timeout & Chrome visibility parameter settings */}
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3.5 sm:p-4 space-y-4">
            <div className="flex flex-col gap-0.5">
              <h4 className="text-sm font-semibold flex items-center gap-1.5 text-foreground">
                <Clock className="size-4 text-primary" />
                {isVi ? "Thông số trình duyệt & tạo clip" : "Browser & clip parameters"}
              </h4>
              <p className="text-xs text-muted-foreground">
                {isVi
                  ? "Cấu hình cách mở Chrome khi kiểm tra phiên / tạo clip và thời gian chờ tối đa."
                  : "Configure Chrome window visibility during checks/runs and max clip timeout."}
              </p>
            </div>

            <form noValidate onSubmit={handleSaveTimeout} className="space-y-4">
              {/* Chrome visibility selector */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-muted-foreground">
                  {isVi ? "Chế độ Chrome khi kiểm tra & tạo clip:" : "Chrome mode for check & clip runs:"}
                </span>
                <div className="grid w-full grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1 sm:inline-flex sm:w-auto">
                  <button
                    type="button"
                    aria-pressed={browserHidden}
                    onClick={(e) => {
                      setBrowserHidden(true)
                      void handleSaveTimeout(e, true)
                    }}
                    className={cn(
                      "inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer sm:px-3",
                      browserHidden
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <EyeOff className="size-3.5 shrink-0" />
                    <span>{isVi ? "Chạy ngầm (ẩn)" : "Hidden (background)"}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={!browserHidden}
                    onClick={(e) => {
                      setBrowserHidden(false)
                      void handleSaveTimeout(e, false)
                    }}
                    className={cn(
                      "inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer sm:px-3",
                      !browserHidden
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Eye className="size-3.5 shrink-0" />
                    <span>{isVi ? "Mở cửa sổ (hiện)" : "Open window (visible)"}</span>
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {isVi
                    ? "Chọn 'Mở cửa sổ' khi muốn quan sát trực tiếp Chrome lúc kiểm tra phiên hoặc tạo clip. Cửa sổ Đăng nhập luôn mở hiển thị."
                    : "Choose 'Open window' to watch Chrome directly during session checks or clip runs. Login windows are always visible."}
                </p>
              </div>

              {/* Timeout + Submit */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="muse-clip-timeout-input"
                      className="text-xs font-medium text-muted-foreground whitespace-nowrap"
                    >
                      {isVi ? "Thời gian chờ tối đa (giây):" : "Max wait per clip (seconds):"}
                    </label>
                    <Input
                      id="muse-clip-timeout-input"
                      type="number"
                      inputMode="numeric"
                      min={60}
                      max={900}
                      className="w-28 h-9 sm:h-8 text-sm bg-background"
                      value={timeoutSec}
                      onChange={(e) => {
                        setTimeoutSec(e.target.value)
                        setTimeoutSaved(false)
                      }}
                    />
                  </div>

                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={timeoutPending}
                    className="h-9 sm:h-8 text-xs font-medium cursor-pointer"
                  >
                    {timeoutPending ? <Loader2 className="size-3.5 mr-1.5 animate-spin" /> : null}
                    {isVi ? "Lưu thông số" : "Save parameters"}
                  </Button>

                  {timeoutSaved && (
                    <span className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                      <Check className="size-3.5" />
                      {isVi ? "Đã lưu thành công" : "Saved successfully"}
                    </span>
                  )}

                  {timeoutError && (
                    <span className="text-xs text-destructive font-medium">{timeoutError}</span>
                  )}
                </div>

                <p className="text-[11px] text-muted-foreground">
                  {isVi
                    ? "Giới hạn từ 60 đến 900 giây (mặc định 180 giây = 3 phút). Worker sẽ bỏ cuộc nếu quá thời gian này."
                    : "Between 60 and 900 seconds (default 180 seconds = 3 minutes). The worker gives up if this timeout is exceeded."}
                </p>
              </div>
            </form>
          </div>

          <div className="border-t border-border/60" />
          {/* Notice: Pending Login Banner */}
          {hasPendingLogin && (
            <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-4 text-sm text-blue-900 dark:text-blue-100 flex items-start gap-3">
              <Loader2 className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5 animate-spin" />
              <div className="space-y-1">
                <p className="font-semibold text-xs sm:text-sm">
                  {isVi
                    ? "Đang chờ đăng nhập trên máy chủ: đăng nhập Meta trong cửa sổ Chrome vừa mở, xong thì đóng cửa sổ (tự đóng sau 10 phút)."
                    : "Waiting for login on the server: log in to Meta in the newly opened Chrome window, then close the window (auto-closes after 10 minutes)."}
                </p>
                <p className="text-xs text-blue-800 dark:text-blue-200">
                  {isVi
                    ? "Hệ thống sẽ tự động làm mới khi đăng nhập hoàn tất."
                    : "The page will refresh automatically once completed."}
                </p>
              </div>
            </div>
          )}

          {/* Status feedback message */}
          {statusNotice && (
            <div
              className={cn(
                "flex items-center gap-2 rounded-md p-3 text-sm font-medium border",
                statusNotice.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              )}
            >
              {statusNotice.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
              )}
              <span>{statusNotice.message}</span>
            </div>
          )}

          {/* Accounts List */}
          <div className="space-y-3">
            {accounts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                <p>
                  {isVi
                    ? "Chưa có tài khoản Muse nào. Hãy thêm tài khoản đầu tiên bên dưới để bắt đầu."
                    : "No Muse accounts yet. Add your first account below to get started."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {accounts.map((acc) => {
                  const isAccountBusy =
                    acc.busy ||
                    acc.pendingJob !== null ||
                    (isPending && activeAccountId === acc.id)

                  let stateBadge: {
                    label: string
                    className: string
                    dotClass: string
                  }
                  if (acc.sessionState === "ok") {
                    stateBadge = {
                      label: isVi ? "Đã đăng nhập" : "Logged in",
                      className:
                        "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                      dotClass: "bg-emerald-500",
                    }
                  } else if (acc.sessionState === "expired") {
                    stateBadge = {
                      label: isVi ? "Hết phiên" : "Expired",
                      className:
                        "border-destructive/30 bg-destructive/10 text-destructive",
                      dotClass: "bg-destructive",
                    }
                  } else if (acc.sessionState === "restricted") {
                    stateBadge = {
                      label: isVi ? "Bị hạn chế" : "Restricted",
                      className:
                        "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                      dotClass: "bg-amber-500",
                    }
                  } else {
                    stateBadge = {
                      label: isVi ? "Chưa kiểm tra" : "Not checked",
                      className:
                        "border-border bg-muted/60 text-muted-foreground",
                      dotClass: "bg-muted-foreground/60",
                    }
                  }

                  const checkedAtText = acc.checkedAt
                    ? new Date(acc.checkedAt).toLocaleString(
                        isVi ? "vi-VN" : "en-US",
                        {
                          dateStyle: "short",
                          timeStyle: "short",
                        }
                      )
                    : isVi
                      ? "Chưa kiểm tra"
                      : "Never"

                  return (
                    <div
                      key={acc.id}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card/60 p-3.5 transition-colors",
                        acc.isDefault && "border-primary/40 bg-primary/5"
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-foreground">
                              {acc.name}
                            </span>

                            {acc.isDefault && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                                {isVi ? "Mặc định" : "Default"}
                              </span>
                            )}

                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                                stateBadge.className
                              )}
                            >
                              <span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  stateBadge.dotClass
                                )}
                              />
                              {stateBadge.label}
                            </span>

                            {acc.pendingJob === "login" && (
                              <span className="inline-flex items-center gap-1 rounded bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:text-blue-300">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                {isVi ? "Đang đăng nhập…" : "Logging in…"}
                              </span>
                            )}

                            {acc.pendingJob === "check" && (
                              <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                {isVi ? "Đang kiểm tra…" : "Checking…"}
                              </span>
                            )}
                          </div>

                          <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {isVi ? "Kiểm tra gần nhất: " : "Last checked: "}
                            <span className="font-mono">{checkedAtText}</span>
                          </p>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* Check button */}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isAccountBusy}
                          onClick={() => handleCheck(acc)}
                          className="h-9 sm:h-8 text-xs px-2.5"
                          title={
                            isVi
                            ? "Kiểm tra trạng thái phiên đăng nhập trên máy chủ"
                            : "Check session status on server"
                          }
                        >
                          {isPending && activeAccountId === acc.id ? (
                            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="mr-1 h-3.5 w-3.5" />
                          )}
                          {isVi ? "Kiểm tra" : "Check"}
                        </Button>

                        {/* Relogin button */}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isAccountBusy}
                          onClick={() => handleRelogin(acc)}
                          className="h-9 sm:h-8 text-xs px-2.5"
                          title={
                            isVi
                              ? "Mở cửa sổ Chrome để đăng nhập lại"
                              : "Open Chrome window to re-login"
                          }
                        >
                          {isVi ? "Đăng nhập lại" : "Re-login"}
                        </Button>

                        {/* Set Default button */}
                        {!acc.isDefault && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isAccountBusy}
                            onClick={() => handleSetDefault(acc)}
                            className="h-9 sm:h-8 text-xs px-2.5 text-muted-foreground hover:text-foreground"
                            title={
                              isVi
                                ? "Đặt làm tài khoản ưu tiên khi tạo video"
                                : "Set as preferred account for video generation"
                            }
                          >
                            <Star className="mr-1 h-3.5 w-3.5" />
                            {isVi ? "Đặt mặc định" : "Set default"}
                          </Button>
                        )}

                        {/* Delete button */}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={isAccountBusy}
                          onClick={() => setAccountToDelete(acc)}
                          className="h-9 w-9 sm:h-8 sm:w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          title={isVi ? "Xóa tài khoản này" : "Delete account"}
                          aria-label={isVi ? "Xóa tài khoản này" : "Delete account"}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Add Account Form */}
          <form
            onSubmit={handleAddAccount}
            className="pt-4 border-t border-border/70 space-y-3"
          >
            <div className="space-y-1">
              <label
                htmlFor="new-account-name"
                className="text-xs font-semibold text-foreground"
              >
                {isVi ? "Thêm tài khoản mới" : "Add new account"}
              </label>
              <p className="text-[11px] text-muted-foreground">
                {isVi
                  ? "Nhập tên gợi nhớ (1–40 ký tự). Sau khi thêm, hệ thống sẽ mở cửa sổ Chrome trên máy chủ để bạn đăng nhập Meta/Muse."
                  : "Enter a memorable name (1–40 chars). A Chrome window will open on the server for Meta/Muse login."}
              </p>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <Input
                id="new-account-name"
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value)
                  if (formError) setFormError(null)
                }}
                maxLength={40}
                placeholder={
                  isVi
                    ? "Ví dụ: Tài khoản Muse 1"
                    : "e.g. Primary Muse Account"
                }
                className="h-9 text-sm"
                disabled={isPending}
              />

              <Button
                type="submit"
                variant="default"
                disabled={isPending || !newName.trim()}
                className="h-9 shrink-0 text-xs px-3.5"
              >
                {isPending && !activeAccountId ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                )}
                {isVi ? "Thêm và đăng nhập" : "Add and login"}
              </Button>
            </div>

            {formError && (
              <p className="text-xs text-destructive font-medium flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {formError}
              </p>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Confirmation Dialog for Deletion */}
      <Dialog
        open={Boolean(accountToDelete)}
        onOpenChange={(open) => !open && setAccountToDelete(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              {isVi
                ? "Xác nhận xóa tài khoản Muse"
                : "Confirm Delete Muse Account"}
            </DialogTitle>
            <DialogDescription className="text-sm pt-2 leading-relaxed">
              {isVi ? (
                <>
                  Bạn có chắc chắn muốn xóa tài khoản{" "}
                  <strong className="text-foreground">
                    &ldquo;{accountToDelete?.name}&rdquo;
                  </strong>
                  ? Thao tác này sẽ{" "}
                  <span className="font-semibold text-destructive">
                    xóa luôn phiên đăng nhập trên máy chủ
                  </span>{" "}
                  và không thể hoàn tác.
                </>
              ) : (
                <>
                  Are you sure you want to delete account{" "}
                  <strong className="text-foreground">
                    &ldquo;{accountToDelete?.name}&rdquo;
                  </strong>
                  ? This will{" "}
                  <span className="font-semibold text-destructive">
                    permanently delete session files on the server
                  </span>{" "}
                  and cannot be undone.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAccountToDelete(null)}
            >
              {isVi ? "Hủy" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleDeleteConfirm}
            >
              {isVi ? "Xác nhận xóa" : "Delete permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
