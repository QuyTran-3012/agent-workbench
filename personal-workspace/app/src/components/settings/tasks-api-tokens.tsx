"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { Locale } from "@/lib/i18n"
import type { TaskTokenDTO } from "@/modules/tasks/api-tokens"
import {
  createTasksTokenAction,
  revokeTasksTokenAction,
} from "@/modules/tasks/token-actions"

export function TasksApiTokens({
  locale,
  initialTokens,
}: {
  locale: Locale
  initialTokens: TaskTokenDTO[]
}) {
  const vi = locale === "vi"
  const [tokens, setTokens] = useState(initialTokens)
  const [role, setRole] = useState<"planner" | "executor">("executor")
  const [agent, setAgent] = useState("antigravity")
  const [customAgent, setCustomAgent] = useState(false)
  const [name, setName] = useState("")
  const [days, setDays] = useState(30)
  const [issuedTokens, setIssuedTokens] = useState<
    Array<{
      id: string
      name: string
      secret: string
      profile: string
      revealed: boolean
    }>
  >([])
  const [message, setMessage] = useState("")
  const [pending, start] = useTransition()
  const error = vi
    ? "Không thực hiện được. Kiểm tra thông tin và quyền Tasks rồi thử lại."
    : "Unable to complete. Check the input and Tasks access, then try again."
  const selectClass =
    "min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground md:min-h-9"

  return (
    <section
      className="flex max-w-3xl flex-col gap-6"
      aria-labelledby="tasks-token-title"
    >
      <div>
        <h2 id="tasks-token-title" className="text-lg font-semibold">
          {vi ? "API token cho Tasks" : "Tasks API tokens"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {vi
            ? "Kết nối công cụ và agent với task của bạn. Có thể thu hồi quyền truy cập bất kỳ lúc nào."
            : "Connect tools and agents to your tasks. You can revoke access at any time."}
        </p>
      </div>
      {message && (
        <p role="status" className="rounded-lg border p-3 text-sm">
          {message}
        </p>
      )}
      {issuedTokens.map((issued) => (
        <Card key={issued.id}>
          <CardHeader>
            <CardTitle>
              {vi ? "Lưu token ngay" : "Save your token now"} — {issued.name}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm">
              {vi
                ? "Token chỉ hiển thị lần này. Không dán vào chat, prompt hoặc đưa vào Git."
                : "This token is shown only once. Keep it out of chats, prompts and Git."}
            </p>
            <label
              htmlFor={`new-task-token-${issued.id}`}
              className="text-sm font-medium"
            >
              Token
            </label>
            <Input
              id={`new-task-token-${issued.id}`}
              data-testid="issued-task-token"
              autoComplete="off"
              type={issued.revealed ? "text" : "password"}
              value={issued.secret}
              readOnly
              className="font-mono"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setIssuedTokens((current) =>
                    current.map((row) =>
                      row.id === issued.id
                        ? { ...row, revealed: !row.revealed }
                        : row
                    )
                  )
                }
              >
                {issued.revealed ? (vi ? "Ẩn" : "Hide") : vi ? "Hiện" : "Show"}
              </Button>
              <Button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(issued.secret)
                    setMessage(vi ? "Đã sao chép token." : "Token copied.")
                  } catch {
                    setMessage(
                      vi
                        ? "Không truy cập được clipboard. Bấm Hiện để sao chép thủ công."
                        : "Clipboard unavailable. Show the token to copy it manually."
                    )
                  }
                }}
              >
                {vi ? "Sao chép token" : "Copy token"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIssuedTokens((current) =>
                    current.filter((row) => row.id !== issued.id)
                  )
                }}
              >
                {vi ? "Đã lưu, đóng" : "Saved, dismiss"}
              </Button>
            </div>
            <p className="text-sm">
              {vi
                ? "Ở terminal trong repo, chạy lệnh sau rồi dán token vào ô nhập ẩn:"
                : "In a terminal at the repository root, run this command and paste the token into the hidden prompt:"}
            </p>
            <code className="rounded-md bg-muted p-3 text-xs break-all">
              node tools/delegate-tasks.mjs connect {issued.profile}
            </code>
          </CardContent>
        </Card>
      ))}
      <Card>
        <CardHeader>
          <CardTitle>{vi ? "Tạo token" : "Create token"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              setMessage("")
              start(async () => {
                try {
                  const result = await createTasksTokenAction({
                    name,
                    role,
                    agent: role === "executor" ? agent : null,
                    days,
                  })
                  if (!result.ok) {
                    setMessage(
                      result.code === "TOKEN_LIMIT"
                        ? vi
                          ? "Đã có 20 token còn hiệu lực. Thu hồi token không dùng trước khi tạo thêm."
                          : "You already have 20 active tokens. Revoke an unused token before creating another."
                        : error
                    )
                    return
                  }
                  setIssuedTokens((current) => [
                    ...current,
                    {
                      id: result.id,
                      name: name.trim(),
                      secret: result.token,
                      profile:
                        role === "planner"
                          ? "planner"
                          : agent.trim().toLowerCase(),
                      revealed: false,
                    },
                  ])
                  setName("")
                  // The list never receives or retains the raw secret.
                  setTokens((current) => [
                    {
                      id: result.id,
                      name: name.trim(),
                      role,
                      agent:
                        role === "executor" ? agent.trim().toLowerCase() : null,
                      prefix: result.token.slice(0, 12),
                      expiresAt: new Date(
                        Date.now() + days * 86400000
                      ).toISOString(),
                      revokedAt: null,
                      lastUsedAt: null,
                      createdAt: new Date().toISOString(),
                    },
                    ...current,
                  ])
                } catch {
                  setMessage(error)
                }
              })
            }}
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="token-name" className="text-sm font-medium">
                {vi ? "Tên token" : "Token name"}
              </label>
              <Input
                id="token-name"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={pending}
                autoComplete="off"
                placeholder={
                  vi
                    ? "Ví dụ: Antigravity trên máy này"
                    : "For example: Antigravity on this computer"
                }
                className="min-h-11 md:min-h-9"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="token-role" className="text-sm font-medium">
                  {vi ? "Quyền truy cập" : "Access role"}
                </label>
                <select
                  id="token-role"
                  className={selectClass}
                  value={role}
                  onChange={(e) => setRole(e.target.value as typeof role)}
                  disabled={pending}
                >
                  <option value="executor">
                    {vi ? "Thực thi task" : "Task executor"}
                  </option>
                  <option value="planner">
                    {vi ? "Lập plan và review" : "Planner and reviewer"}
                  </option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="token-days" className="text-sm font-medium">
                  {vi ? "Hết hạn sau" : "Expires after"}
                </label>
                <select
                  id="token-days"
                  className={selectClass}
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                  disabled={pending}
                >
                  {[7, 30, 90].map((day) => (
                    <option key={day} value={day}>
                      {day} {vi ? "ngày" : "days"}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {role === "executor" && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="token-agent" className="text-sm font-medium">
                  Agent
                </label>
                <select
                  id="token-agent"
                  required
                  value={customAgent ? "other" : agent}
                  onChange={(e) => {
                    const next = e.target.value
                    setCustomAgent(next === "other")
                    setAgent(next === "other" ? "" : next)
                  }}
                  disabled={pending}
                  className={selectClass}
                >
                  <option value="codex">Codex</option>
                  <option value="antigravity">Antigravity</option>
                  <option value="claude">Claude</option>
                  <option value="other">{vi ? "Khác…" : "Other…"}</option>
                </select>
                {customAgent && (
                  <>
                    <label
                      htmlFor="token-custom-agent"
                      className="mt-2 text-sm font-medium"
                    >
                      {vi ? "Tên agent khác" : "Custom agent name"}
                    </label>
                    <Input
                      id="token-custom-agent"
                      required
                      pattern="[a-z][a-z0-9-]*"
                      maxLength={64}
                      value={agent}
                      onChange={(e) => setAgent(e.target.value.toLowerCase())}
                      disabled={pending}
                      placeholder="my-agent"
                      className="min-h-11 md:min-h-9"
                    />
                  </>
                )}
              </div>
            )}
            <p className="text-sm text-muted-foreground">
              {role === "executor"
                ? vi
                  ? "Chỉ đọc task giao đúng agent này, nhận việc và gửi báo cáo. Không tạo task, đổi prompt, đổi người được giao hoặc tự đánh dấu Done."
                  : "Can read tasks assigned to this agent, claim work and submit reports. Cannot create tasks, change prompts or assignment, or mark Done."
                : vi
                  ? "Được đọc, tạo, giao việc và nghiệm thu task thuộc tài khoản của bạn. Chỉ cấp cho agent lập kế hoạch hoặc review."
                  : "Can read, create, assign and accept tasks belonging to your account. Give this role only to your planner or reviewer."}
            </p>
            <Button
              type="submit"
              disabled={pending}
              className="min-h-11 self-start md:min-h-9"
            >
              {pending
                ? vi
                  ? "Đang xử lý…"
                  : "Working…"
                : vi
                  ? "Tạo token"
                  : "Create token"}
            </Button>
          </form>
        </CardContent>
      </Card>
      <div className="flex flex-col gap-3">
        <h3 className="font-semibold">{vi ? "Token đã tạo" : "Your tokens"}</h3>
        {tokens.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {vi ? "Chưa có token." : "No tokens yet."}
          </p>
        )}
        {tokens.map((token) => (
          <div
            key={token.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4"
          >
            <div className="min-w-0">
              <p className="font-medium break-words">{token.name}</p>
              <p className="text-xs break-all text-muted-foreground">
                {token.prefix}… · {token.role}{" "}
                {token.agent ? `· ${token.agent}` : ""}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {token.revokedAt
                  ? vi
                    ? "Đã thu hồi"
                    : "Revoked"
                  : new Date(token.expiresAt) <= new Date()
                    ? vi
                      ? "Đã hết hạn"
                      : "Expired"
                    : `${vi ? "Hết hạn" : "Expires"}: ${new Date(token.expiresAt).toLocaleDateString(vi ? "vi-VN" : "en-US")}`}
              </p>
            </div>
            {!token.revokedAt && (
              <Button
                variant="outline"
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    try {
                      const result = await revokeTasksTokenAction(token.id)
                      if (!result.ok) {
                        setMessage(error)
                        return
                      }
                      setTokens((current) =>
                        current.map((row) =>
                          row.id === token.id
                            ? { ...row, revokedAt: new Date().toISOString() }
                            : row
                        )
                      )
                      setIssuedTokens((current) =>
                        current.filter((row) => row.id !== token.id)
                      )
                      setMessage(
                        vi
                          ? "Đã thu hồi token. Những lần gọi API tiếp theo sẽ bị từ chối."
                          : "Token revoked. Further API calls will be rejected."
                      )
                    } catch {
                      setMessage(error)
                    }
                  })
                }
              >
                {vi ? "Thu hồi" : "Revoke"}
              </Button>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
