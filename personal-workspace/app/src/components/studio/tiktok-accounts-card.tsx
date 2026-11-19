"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, CheckCircle2, Loader2, Plus, RefreshCw, ShieldAlert, Star, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import type { Locale } from "@/lib/i18n"
import type { TikTokAccountView } from "@/modules/studio/tiktok-accounts"
import { addTikTokAccount, checkTikTokAccount, deleteTikTokAccount, reloginTikTokAccount, setDefaultTikTokAccount } from "@/modules/studio/tiktok-account-actions"

export function TikTokAccountsCard({ accounts, locale }: { accounts: TikTokAccountView[]; locale: Locale }) {
  const router = useRouter()
  const isVi = locale === "vi"
  const [name, setName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const [active, setActive] = useState<string | null>(null)

  const hasBusyAccount = active !== null || accounts.some((account) => account.busy)

  useEffect(() => {
    if (!hasBusyAccount) return
    const timer = window.setInterval(() => router.refresh(), 1_500)
    return () => window.clearInterval(timer)
  }, [hasBusyAccount, router])

  const run = (id: string, fn: () => Promise<{ ok: boolean; code?: string }>, success: string) => start(async () => {
    setActive(id); setError(null); setNotice(null)
    const result = await fn()
    if (!result.ok) setError(result.code ?? "UNKNOWN")
    else setNotice(success)
    setActive(null)
    router.refresh()
  })

  const errorText: Record<string, string> = {
    INVALID: isVi ? "Tên tài khoản không hợp lệ." : "Invalid account name.",
    DUPLICATE: isVi ? "Tên tài khoản đã tồn tại." : "Account name already exists.",
    BUSY: isVi ? "Tài khoản đang có tác vụ khác." : "This account is busy.",
    FORBIDDEN: isVi ? "Bạn không có quyền thực hiện." : "You are not allowed to do that.",
    NOT_FOUND: isVi ? "Không tìm thấy tài khoản." : "Account not found.",
    UNKNOWN: isVi ? "Đã có lỗi xảy ra." : "Something went wrong.",
  }

  const state = (value: TikTokAccountView["sessionState"]) => {
    if (value === "ok") return { label: isVi ? "Đã đăng nhập" : "Logged in", cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", icon: CheckCircle2 }
    if (value === "challenge") return { label: isVi ? "Cần xử lý bảo mật" : "Security challenge", cls: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300", icon: ShieldAlert }
    if (value === "expired") return { label: isVi ? "Hết phiên" : "Expired", cls: "border-destructive/30 bg-destructive/10 text-destructive", icon: AlertCircle }
    return { label: isVi ? "Chưa kiểm tra" : "Not checked", cls: "border-border bg-muted/60 text-muted-foreground", icon: AlertCircle }
  }

  const add = (event: React.FormEvent) => {
    event.preventDefault()
    start(async () => {
      setError(null); setNotice(null)
      const result = await addTikTokAccount({ name })
      if (!result.ok) setError(result.code)
      else { setName(""); setNotice(isVi ? "Đã thêm tài khoản. Chrome sẽ mở để bạn đăng nhập." : "Account added. Chrome will open for login.") }
      router.refresh()
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isVi ? "Tài khoản TikTok" : "TikTok accounts"}</CardTitle>
        <CardDescription>{isVi ? "Mỗi tài khoản dùng một Chrome profile riêng. Đăng nhập lần đầu sẽ mở cửa sổ để bạn thao tác thủ công." : "Each account uses an isolated Chrome profile. First login opens a window for manual interaction."}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {accounts.length === 0 ? <div className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">{isVi ? "Chưa có tài khoản TikTok." : "No TikTok accounts yet."}</div> : (
          <div className="grid gap-3">
            {accounts.map((account) => {
              const badge = state(account.sessionState); const Icon = badge.icon; const busy = account.busy || (pending && active === account.id)
              return <div key={account.id} className={cn("flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5", account.isDefault && "border-primary/40 bg-primary/5")}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm">{account.name}</span>
                    {account.isDefault && <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-700 dark:text-amber-300"><Star className="size-3 fill-amber-500 text-amber-500" />{isVi ? "Mặc định" : "Default"}</span>}
                    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]", badge.cls)}><Icon className="size-3" />{badge.label}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">{isVi ? "Kiểm tra gần nhất: " : "Last checked: "}{account.checkedAt ? new Date(account.checkedAt).toLocaleString(isVi ? "vi-VN" : "en-US") : (isVi ? "Chưa kiểm tra" : "Never")}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => run(account.id, () => checkTikTokAccount(account.id), isVi ? "Đã xếp hàng kiểm tra." : "Check queued.")}><RefreshCw className={cn("mr-1 size-3.5", busy && "animate-spin")} />{isVi ? "Kiểm tra" : "Check"}</Button>
                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => run(account.id, () => reloginTikTokAccount(account.id), isVi ? "Đã mở tác vụ đăng nhập." : "Login queued.")}>{isVi ? "Đăng nhập lại" : "Re-login"}</Button>
                  {!account.isDefault && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => run(account.id, () => setDefaultTikTokAccount(account.id), isVi ? "Đã đặt mặc định." : "Default account set.")}><Star className="mr-1 size-3.5" />{isVi ? "Mặc định" : "Default"}</Button>}
                  <Button type="button" size="icon" variant="ghost" disabled={busy} aria-label={isVi ? "Xóa tài khoản TikTok" : "Delete TikTok account"} onClick={() => { if (window.confirm(isVi ? `Xóa tài khoản “${account.name}”?` : `Delete “${account.name}”?`)) run(account.id, () => deleteTikTokAccount(account.id), isVi ? "Đã xóa tài khoản." : "Account deleted.") }}><Trash2 className="size-3.5 text-destructive" /></Button>
                </div>
              </div>
            })}
          </div>
        )}
        <form onSubmit={add} className="flex flex-wrap gap-2 border-t pt-4 sm:flex-nowrap">
          <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} placeholder={isVi ? "Tên gợi nhớ, ví dụ: TikTok chính" : "Friendly name, e.g. Primary TikTok"} disabled={pending} aria-label={isVi ? "Tên tài khoản TikTok mới" : "New TikTok account name"} />
          <Button type="submit" disabled={pending || !name.trim()} className="shrink-0"><Plus className="mr-1.5 size-4" />{isVi ? "Thêm và đăng nhập" : "Add and login"}</Button>
        </form>
        {error && <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-destructive"><AlertCircle className="size-3.5" />{errorText[error] ?? errorText.UNKNOWN}</p>}
        {notice && <p role="status" className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="size-3.5" />{notice}</p>}
        {pending && !active && <p className="text-xs text-muted-foreground"><Loader2 className="mr-1 inline size-3.5 animate-spin" />{isVi ? "Đang xử lý…" : "Working…"}</p>}
      </CardContent>
    </Card>
  )
}
