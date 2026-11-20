import "server-only"

import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, Settings, Send, ShieldCheck, Terminal, Workflow } from "lucide-react"

import { getLocale } from "@/lib/get-locale"
import { dictionaries } from "@/lib/i18n"
import { isAdmin } from "@/modules/access/is-admin"
import { requireUser } from "@/server/session"
import { getTelegramServiceStatus } from "@/modules/ai-office/telegram/status"

export default async function AiOfficeTelegramPage() {
  const user = await requireUser()
  if (!isAdmin(user)) notFound()

  const locale = await getLocale()
  const t = dictionaries[locale]
  const status = getTelegramServiceStatus()

  const commands = [
    { command: "/projects", desc: "Liệt kê các dự án được ủy quyền trong hệ thống." },
    { command: "/plans", desc: "Liệt kê danh sách các plan đã lưu." },
    { command: "/plan <TASK-n>", desc: "Xem chi tiết plan, digest và version liên kết với task." },
    { command: "/new <dự_án> <yêu cầu>", desc: "Tạo yêu cầu intake mới (source=telegram)." },
    { command: "/draft_list", desc: "Liệt kê 10 draft chưa có plan kèm id ngắn." },
    { command: "/approve_draft_plan <id>", desc: "Duyệt draft: lập plan (mô phỏng, không chạy CLI thật) và tạo các task chờ duyệt." },
    { command: "/rewrite_plan <TASK-n>", desc: "Viết lại plan chứa task đó; chỉ được khi chưa task nào chạy." },
    { command: "/approve <TASK-n>", desc: "Gửi tóm tắt + nút xác nhận duyệt plan (nonce 10 phút, chưa chạy mã)." },
    { command: "/start <TASK-n>", desc: "Gửi tóm tắt + nút xác nhận khởi chạy task đã duyệt (nonce 10 phút)." },
    { command: "/status [TASK-n]", desc: "Xem stage, vai trò, sức khỏe của task hoặc tổng quan hệ thống." },
    { command: "/logs <TASK-n>", desc: "Xem log mới nhất đã lọc dữ liệu nhạy cảm và giới hạn độ dài." },
    { command: "/pause <TASK-n>", desc: "Yêu cầu tạm dừng task đang chạy." },
    { command: "/cancel <TASK-n>", desc: "Yêu cầu hủy task." },
    { command: "/deploy <TASK-n>", desc: "Mở luồng release (production yêu cầu phê duyệt riêng biệt)." },
  ]

  return (
    <section className="flex min-w-0 max-w-full flex-1 flex-col gap-6 p-4 md:p-6 overflow-auto">
      {/* Breadcrumb & Navigation */}
      <header className="flex flex-col gap-2">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link
            href="/ai-office"
            className="flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <Workflow className="size-3.5" />
            {t.nav.aiOffice}
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="flex items-center gap-1">
            <Settings className="size-3.5" />
            {t.nav.settings}
          </span>
          <ChevronRight className="size-3.5" />
          <span className="font-medium text-foreground flex items-center gap-1">
            <Send className="size-3.5" />
            Telegram
          </span>
        </nav>

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t.aiOffice.telegram.title}
          </h1>
          <p className="text-sm text-muted-foreground max-w-3xl">
            {t.aiOffice.telegram.description}
          </p>
        </div>
      </header>

      {/* Status Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border bg-card p-4 text-card-foreground shadow-xs">
          <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Tích hợp Telegram
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold ${
                status.enabled
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {status.enabled ? t.aiOffice.telegram.enabled : t.aiOffice.telegram.disabled}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Biến: AI_OFFICE_TELEGRAM_DISABLED=1
          </p>
        </div>

        <div className="rounded-lg border bg-card p-4 text-card-foreground shadow-xs">
          <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Cấu hình Bot Token
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold ${
                status.configured
                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
              }`}
            >
              {status.configured
                ? t.aiOffice.telegram.configured
                : t.aiOffice.telegram.notConfigured}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {status.botUsername ? `@${status.botUsername}` : "Chỉ nạp qua env worker"}
          </p>
        </div>

        <div className="rounded-lg border bg-card p-4 text-card-foreground shadow-xs">
          <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Tình trạng Poller
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold ${
                status.polling
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 animate-pulse"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {status.polling
                ? t.aiOffice.telegram.pollingActive
                : t.aiOffice.telegram.pollingIdle}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {status.lastPolledAt
              ? `Lần poll cuối: ${new Date(status.lastPolledAt).toLocaleTimeString()}`
              : "Chưa kích hoạt polling"}
          </p>
        </div>

        <div className="rounded-lg border bg-card p-4 text-card-foreground shadow-xs">
          <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            {t.aiOffice.telegram.allowlistCount}
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">
            {status.allowlistCount}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Chỉ user ID / @username được cấp quyền
          </p>
        </div>
      </div>

      {/* Security Notice Banner */}
      <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-4 text-blue-900 dark:text-blue-100 flex items-start gap-3">
        <ShieldCheck className="size-5 text-blue-500 shrink-0 mt-0.5" />
        <div className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">{t.aiOffice.telegram.securityNoticeTitle}</span>
          <p className="text-muted-foreground text-xs leading-relaxed">
            {t.aiOffice.telegram.securityNoticeDesc}
          </p>
        </div>
      </div>

      {/* Commands Table */}
      <div className="rounded-lg border bg-card p-4 md:p-6 text-card-foreground shadow-xs flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Terminal className="size-4 text-muted-foreground" />
          <h2 className="text-base font-semibold">{t.aiOffice.telegram.commandsCheatSheet}</h2>
        </div>
        <p className="text-xs text-muted-foreground">
          {t.aiOffice.telegram.commandsDescription}
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="py-2 px-3 font-medium">Lệnh (Command)</th>
                <th className="py-2 px-3 font-medium">Hành vi & Quy định an toàn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {commands.map((cmd) => (
                <tr key={cmd.command} className="hover:bg-muted/50 transition-colors">
                  <td className="py-2.5 px-3 font-mono font-semibold text-foreground">
                    {cmd.command}
                  </td>
                  <td className="py-2.5 px-3 text-muted-foreground leading-relaxed">
                    {cmd.desc}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
