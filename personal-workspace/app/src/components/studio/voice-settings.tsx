"use client"

import { useState, useTransition } from "react"
import { LoaderCircle, Play, RefreshCw, Star } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  saveVoicePreferenceAction,
  syncVoicesAction,
} from "@/modules/studio/philosophy/voices-actions"
import type { VoicePreference, VoiceView } from "@/modules/studio/philosophy/voices"

export function previewVoice(id: string) {
  void new Audio(`/api/studio/voices/${encodeURIComponent(id)}/preview`).play().catch(() => {})
}

export function VoiceSettings({
  voices,
  preference,
  isAdmin,
}: {
  voices: VoiceView[]
  preference: VoicePreference
  isAdmin: boolean
}) {
  const [pref, setPref] = useState(preference)
  const [msg, setMsg] = useState<string | null>(null)
  const [pending, start] = useTransition()

  const fav = (id: string) => pref.favorites.find((f) => f.voiceId === id)
  const toggleFav = (id: string) =>
    setPref((p) => ({
      ...p,
      favorites: fav(id)
        ? p.favorites.filter((f) => f.voiceId !== id)
        : [...p.favorites, { voiceId: id, speed: p.defaultSpeed }],
    }))
  const setSpeed = (id: string, speed: number) =>
    setPref((p) => ({
      ...p,
      favorites: p.favorites.map((f) => (f.voiceId === id ? { ...f, speed } : f)),
    }))

  const sorted = [...voices].sort((a, b) => Number(!!fav(b.id)) - Number(!!fav(a.id)))
  const groups = [
    { label: "Nam", items: sorted.filter((v) => v.gender === "male") },
    { label: "Nữ", items: sorted.filter((v) => v.gender === "female") },
    { label: "Khác", items: sorted.filter((v) => v.gender !== "male" && v.gender !== "female") },
  ].filter((g) => g.items.length)

  const save = () =>
    start(async () => {
      const r = await saveVoicePreferenceAction(pref)
      setMsg(r.ok ? "Đã lưu." : "Không lưu được, kiểm tra lại tốc độ (0.5 - 2).")
    })
  const sync = () =>
    start(async () => {
      const r = await syncVoicesAction()
      setMsg(
        r.ok && "count" in r
          ? `Đã đồng bộ ${r.count} giọng. Tải lại trang để xem.`
          : "Không đồng bộ được, kiểm tra dịch vụ giọng đọc."
      )
    })

  return (
    <section className="flex max-w-5xl flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Giọng đọc</h2>
          <p className="text-xs text-muted-foreground">
            Dùng cho video triết lý. Đánh dấu sao để đưa giọng lên đầu danh sách chọn.
          </p>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <Button type="button" variant="outline" size="sm" onClick={sync} disabled={pending}>
              <RefreshCw className="mr-1.5 size-4" /> Đồng bộ giọng
            </Button>
          )}
          <Button type="button" size="sm" onClick={save} disabled={pending}>
            {pending && <LoaderCircle className="mr-1.5 size-4 animate-spin" />}
            Lưu
          </Button>
        </div>
      </div>
      {msg && (
        <p className="text-xs text-muted-foreground" role="status">
          {msg}
        </p>
      )}
      {voices.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Chưa có giọng nào. Quản trị viên cần bấm &quot;Đồng bộ giọng&quot; khi dịch vụ giọng đọc đang chạy.
        </p>
      )}
      {groups.map((g) => (
        <div key={g.label} className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase text-muted-foreground">{g.label}</h3>
          <ul className="grid gap-1.5 md:grid-cols-2">
            {g.items.map((v) => {
              const f = fav(v.id)
              return (
                <li key={v.id} className="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => previewVoice(v.id)}
                    aria-label={`Nghe thử ${v.name}`}
                    className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Play className="size-4" />
                  </button>
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="default-voice"
                      checked={pref.defaultVoiceId === v.id}
                      onChange={() => setPref((p) => ({ ...p, defaultVoiceId: v.id }))}
                    />
                    <span className="truncate">
                      {v.name}
                      {v.region ? (
                        <span className="text-xs text-muted-foreground"> · {v.region}</span>
                      ) : null}
                    </span>
                  </label>
                  {f && (
                    <Input
                      type="number"
                      step="0.05"
                      min={0.5}
                      max={2}
                      value={f.speed}
                      onChange={(e) => setSpeed(v.id, Number(e.target.value))}
                      aria-label={`Tốc độ ${v.name}`}
                      className="h-9 w-20"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => toggleFav(v.id)}
                    aria-pressed={!!f}
                    aria-label={`Yêu thích ${v.name}`}
                    className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-muted"
                  >
                    <Star
                      className={
                        f ? "size-4 fill-amber-400 text-amber-500" : "size-4 text-muted-foreground"
                      }
                    />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
