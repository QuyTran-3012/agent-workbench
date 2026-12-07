"use client"

import * as React from "react"
import { X, AlertCircle } from "lucide-react"

export type InputKind = "missing_env" | "approve_db_delete"

export type InputResolveAction =
  | { kind: "missing_env"; values: Record<string, string> }
  | { kind: "approve_db_delete"; approve: boolean; note?: string }

export interface InputRequestDialogLabels {
  approve?: string
  reject?: string
  save?: string
}

export interface InputRequestDialogProps {
  taskId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  inputKind?: InputKind
  itemLabels?: string[]
  labels?: InputRequestDialogLabels
  onResolved?: () => void
}

/**
 * Extracts `inputKind` and item labels from the HTML returned by
 * `GET /api/ai-office/tasks/[id]/input-request` when metadata wasn't
 * already passed via event projection.
 */
export function parseInputRequestHtml(html: string): {
  kind: InputKind
  itemLabels: string[]
} {
  const isEnv = html.includes("Lưu và chạy tiếp") || html.includes("env.json")
  if (isEnv) {
    const keys: string[] = []
    const re = /<li><code>([^<]+)<\/code>/g
    let m: RegExpExecArray | null
    while ((m = re.exec(html)) !== null) {
      if (m[1]) keys.push(m[1])
    }
    return { kind: "missing_env", itemLabels: keys }
  }

  const labels: string[] = []
  const re = /<li><strong>([^<]+)<\/strong>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(html)) !== null) {
    if (m[1]) labels.push(m[1])
  }
  return { kind: "approve_db_delete", itemLabels: labels }
}

/**
 * Posts a `missing_env` or `approve_db_delete` resolution to
 * `POST /api/ai-office/tasks/[id]/input-request`, invoking callbacks on success.
 */
export async function submitInputRequest(
  taskId: string,
  action: InputResolveAction,
  opts: {
    fetchFn?: typeof fetch
    onResolved?: () => void
    onOpenChange?: (open: boolean) => void
  } = {}
): Promise<unknown> {
  const fetchFn = opts.fetchFn ?? fetch
  const res = await fetchFn(
    `/api/ai-office/tasks/${encodeURIComponent(taskId)}/input-request`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action),
    }
  )
  const json = (await res.json()) as { ok?: boolean; error?: string; data?: unknown }
  if (!res.ok || !json.ok) {
    throw new Error(json.error || "Không thể xử lý yêu cầu")
  }
  opts.onResolved?.()
  opts.onOpenChange?.(false)
  return json.data
}

export function InputRequestDialog({
  taskId,
  open,
  onOpenChange,
  inputKind: propInputKind,
  itemLabels: propItemLabels,
  labels,
  onResolved,
}: InputRequestDialogProps) {
  const [detected, setDetected] = React.useState<{
    kind: InputKind
    itemLabels: string[]
  } | null>(null)
  const [envValues, setEnvValues] = React.useState<Record<string, string>>({})
  const [note, setNote] = React.useState("")
  const [requestHtml, setRequestHtml] = React.useState("")
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  // The page is shown through srcDoc: a sandboxed iframe that navigates to the route rendered blank in the browser pane.
  // The HTML is built by the pipeline from a fixed template with escaped values, and carries its own CSP.
  React.useEffect(() => {
    if (!open || !taskId) return
    let active = true
    fetch(`/api/ai-office/tasks/${encodeURIComponent(taskId)}/input-request`)
      .then((res) => (res.ok ? res.text() : ""))
      .then((text) => {
        if (active) setRequestHtml(text)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [open, taskId])

  React.useEffect(() => {
    if (!open || !taskId || propInputKind) return
    let active = true
    fetch(`/api/ai-office/tasks/${encodeURIComponent(taskId)}/input-request?format=json`)
      .then(async (res) => {
        if (!res.ok) return null
        const json = (await res.json()) as {
          ok?: boolean
          data?: { kind?: InputKind; itemLabels?: string[] }
        }
        const kind = json.data?.kind
        if (!json.ok || (kind !== "missing_env" && kind !== "approve_db_delete")) return null
        return { kind, itemLabels: json.data?.itemLabels ?? [] }
      })
      .then((found) => {
        if (active && found) setDetected(found)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [open, taskId, propInputKind])

  if (!open || !taskId) return null

  const inputKind = propInputKind ?? detected?.kind
  const itemLabels = propItemLabels ?? detected?.itemLabels ?? []

  const handleSubmitEnv = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setErrorMessage(null)
    try {
      await submitInputRequest(
        taskId,
        { kind: "missing_env", values: envValues },
        { onResolved, onOpenChange }
      )
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDecision = async (approve: boolean) => {
    setIsSubmitting(true)
    setErrorMessage(null)
    try {
      await submitInputRequest(
        taskId,
        {
          kind: "approve_db_delete",
          approve,
          ...(note.trim() ? { note: note.trim() } : {}),
        },
        { onResolved, onOpenChange }
      )
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cần bạn xử lý"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-2xl rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-amber-50/70 dark:bg-amber-950/20">
          <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            Cần bạn xử lý
          </h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
            aria-label="Đóng"
            className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          <iframe
            sandbox=""
            srcDoc={requestHtml}
            title="Chi tiết yêu cầu cần bạn xử lý"
            className="w-full h-72 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white"
          />

          {errorMessage && (
            <div className="rounded-lg bg-red-50 dark:bg-red-950/40 p-3 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {inputKind === "missing_env" && (
            <form onSubmit={handleSubmitEnv} className="space-y-3">
              {itemLabels.map((key) => (
                <div key={key} className="space-y-1">
                  <label
                    htmlFor={`env-input-${key}`}
                    className="block text-xs font-mono font-medium text-neutral-800 dark:text-neutral-200"
                  >
                    {key}
                  </label>
                  <input
                    id={`env-input-${key}`}
                    name={key}
                    type="password"
                    required
                    value={envValues[key] ?? ""}
                    onChange={(e) =>
                      setEnvValues((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium disabled:opacity-50"
                >
                  {labels?.save ?? "Lưu và chạy tiếp"}
                </button>
              </div>
            </form>
          )}

          {inputKind === "approve_db_delete" && (
            <div className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="input-request-note"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Ghi chú (tùy chọn)
                </label>
                <textarea
                  id="input-request-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Nhập ghi chú nếu từ chối..."
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-background px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void handleDecision(false)}
                  disabled={isSubmitting}
                  className="inline-flex items-center px-4 py-2 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium disabled:opacity-50"
                >
                  {labels?.reject ?? "Từ chối"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDecision(true)}
                  disabled={isSubmitting}
                  className="inline-flex items-center px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium disabled:opacity-50"
                >
                  {labels?.approve ?? "Duyệt"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
