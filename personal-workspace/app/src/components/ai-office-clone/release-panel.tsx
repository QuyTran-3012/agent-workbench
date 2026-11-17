"use client"

import { useState } from "react"

export interface ReleaseRow {
  id: string
  taskId: string
  sha: string
  target: string
  state: string
  digest: string
  fresh: boolean
  configured: boolean
}

const text = {
  vi: { empty: "Chưa có release", notConfigured: "chưa cấu hình", approve: "Duyệt", approveProd: "Duyệt production", rollback: "Rollback", stale: "Cấu hình đã đổi, cần tạo lại release" },
  en: { empty: "No releases yet", notConfigured: "not configured", approve: "Approve", approveProd: "Approve production", rollback: "Rollback", stale: "Config changed, create the release again" },
}

export function ReleasePanel({ releases, locale }: { releases: ReleaseRow[]; locale: "vi" | "en" }) {
  const t = text[locale]
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  async function call(r: ReleaseRow, action: "approve" | "approve-production" | "rollback") {
    setBusy(r.id + action)
    setError(null)
    try {
      const res = await fetch(`/api/ai-office-clone/releases/${r.id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ digest: r.digest }),
      })
      if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${res.status}`)
      else window.location.reload()
    } finally {
      setBusy(null)
    }
  }

  if (releases.length === 0) return <p className="text-sm text-muted-foreground">{t.empty}</p>
  return (
    <div className="flex flex-col gap-3">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <ul className="flex flex-col gap-2">
        {releases.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm">
            <span className="font-mono">{r.sha.slice(0, 8)}</span>
            <span>{r.target}</span>
            <span className="font-medium">{r.state}</span>
            {!r.configured && <span className="text-muted-foreground">({t.notConfigured})</span>}
            {!r.fresh && <span className="text-destructive">{t.stale}</span>}
            <span className="ml-auto flex gap-2">
              {r.state === "WAITING_DEPLOY_APPROVAL" && r.fresh && r.configured && (
                <>
                  <button className="rounded border px-2 py-1" disabled={busy !== null} onClick={() => call(r, "approve")}>{t.approve}</button>
                  {r.target === "production" && (
                    <button className="rounded border px-2 py-1" disabled={busy !== null} onClick={() => call(r, "approve-production")}>{t.approveProd}</button>
                  )}
                </>
              )}
              {r.state === "DEPLOYED" && (
                <button className="rounded border px-2 py-1" disabled={busy !== null} onClick={() => call(r, "rollback")}>{t.rollback}</button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
