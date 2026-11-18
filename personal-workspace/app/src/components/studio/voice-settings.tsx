"use client"

import { useState, useTransition, type FormEvent } from "react"
import { LoaderCircle, Play, RefreshCw, Star } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import {
  saveVoicePreferenceAction,
  importElevenVoiceAction,
  setVoiceEnabledAction,
  setVoiceEngineEnabledAction,
  syncElevenVoicesAction,
  syncVoicesAction,
} from "@/modules/studio/philosophy/voices-actions"
import type { VoicePreference, VoiceView } from "@/modules/studio/philosophy/voices"

export function previewVoice(id: string) {
  void new Audio(`/api/studio/voices/${encodeURIComponent(id)}/preview`).play().catch(() => {})
}

export function VoiceSettings({
  voices: initialVoices,
  preference,
  isAdmin,
  engine,
}: {
  engine: "vieneu" | "elevenlabs"
  voices: VoiceView[]
  preference: VoicePreference
  isAdmin: boolean
}) {
  const [pref, setPref] = useState(preference)
  const [allVoices, setAllVoices] = useState(initialVoices)
  const [voiceId, setVoiceId] = useState("")
  const [msg, setMsg] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const [lang, setLang] = useState<"en" | "vi">("en")
  const eleven = engine === "elevenlabs"
  const engineEnabled = (pref.enabledVoiceEngines ?? ["vieneu", "elevenlabs"]).includes(engine)
  const toggleEngine = (checked: boolean) => start(async () => {
    setMsg(null)
    const result = await setVoiceEngineEnabledAction(engine, checked)
    if (!result.ok) { setMsg("Không lưu được trạng thái tab giọng. Vui lòng thử lại."); return }
    setPref((p) => ({ ...p, enabledVoiceEngines: checked
      ? [...new Set([...(p.enabledVoiceEngines ?? ["vieneu", "elevenlabs"]), engine])]
      : (p.enabledVoiceEngines ?? ["vieneu", "elevenlabs"]).filter((e) => e !== engine) }))
    setMsg(checked ? "Đã bật nguồn giọng; chỉ giọng bật riêng mới xuất hiện trong danh sách chọn." : "Đã tắt nguồn giọng; các giọng của tab này được ẩn khỏi danh sách chọn.")
  })
  const voices = allVoices.filter((v) => v.engine === engine && (!eleven || v.language === lang))

  const fav = (id: string) => pref.favorites.find((f) => f.voiceId === id)
  const isEnabled = (id: string) => (pref.enabledVoiceIds ?? []).includes(id)
  const toggleVoice = (id: string, checked: boolean) => start(async () => {
    setMsg(null)
    const result = await setVoiceEnabledAction(id, checked)
    if (!result.ok) { setMsg("Không lưu được trạng thái giọng. Vui lòng thử lại."); return }
    setPref((p) => ({
      ...p,
      enabledVoiceIds: checked ? [...new Set([...(p.enabledVoiceIds ?? []), id])] : (p.enabledVoiceIds ?? []).filter((v) => v !== id),
      defaultVoiceId: !checked && p.defaultVoiceId === id ? null : p.defaultVoiceId,
    }))
    setMsg(checked ? (engineEnabled ? "Đã bật giọng trong danh sách chọn." : "Đã bật giọng riêng. Bật nguồn giọng của tab để hiện trong danh sách chọn.") : "Đã ẩn giọng khỏi danh sách chọn.")
  })
  const toggleFav = (id: string) =>
    setPref((p) => ({
      ...p,
      favorites: fav(id)
        ? p.favorites.filter((f) => f.voiceId !== id)
        : [...p.favorites, { voiceId: id, speed: p.defaultSpeed }],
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
      setMsg(r.ok ? "Đã lưu." : "Không lưu được.")
    })
  const sync = () =>
    start(async () => {
      const saved = await saveVoicePreferenceAction(pref)
      if (!saved.ok) {
        setMsg("Không lưu được các voice đã đánh dấu sao; chưa chạy đồng bộ.")
        return
      }
      const r = await (eleven ? syncElevenVoicesAction() : syncVoicesAction())
      setMsg(
        r.ok && "count" in r
          ? `Đã đồng bộ ${r.count} giọng. Tải lại trang để xem.`
          : "Không đồng bộ được, kiểm tra dịch vụ giọng đọc."
      )
    })
  const importVoice = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    start(async () => {
      setMsg(null)
      const result = await importElevenVoiceAction(voiceId)
      if (!result.ok) {
        setMsg(result.code === "FORBIDDEN" ? "Chỉ quản trị viên mới được nhập voice ElevenLabs." : "Không tìm thấy voice hoặc ElevenLabs đang lỗi.")
        return
      }
      if (!("voice" in result)) {
        setMsg("Không nhận được dữ liệu voice từ ElevenLabs.")
        return
      }
      setAllVoices((current) => current.some((item) => item.id === result.voice.id) ? current.map((item) => item.id === result.voice.id ? result.voice : item) : [...current, result.voice])
      setLang(result.voice.language === "vi" ? "vi" : "en")
      setPref((current) => ({
        ...current,
        favorites: current.favorites.some((favorite) => favorite.voiceId === result.voice.id)
          ? current.favorites
          : [...current.favorites, { voiceId: result.voice.id, speed: current.defaultSpeed }],
        enabledVoiceIds: [...new Set([...(current.enabledVoiceIds ?? []), result.voice.id])],
      }))
      setVoiceId("")
      setMsg(`Đã thêm ${result.voice.name}, tự đánh dấu sao và bật giọng.`)
    })
  }

  return (
    <section className="flex max-w-5xl flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight">{eleven ? "Giọng ElevenLabs" : "Giọng CIT"}</h2>
          <p className="text-xs text-muted-foreground">
            {eleven
              ? "Top 20 giọng nam và 20 giọng nữ dùng nhiều nhất của thư viện ElevenLabs, mỗi ngôn ngữ."
              : "Giọng tiếng Việt chạy trên máy (CIT)."}{" "}
            Bật từng giọng để hiện trong danh sách chọn ở trang chi tiết. Toggle lưu ngay; đánh dấu sao để ưu tiên giọng đã bật.
          </p>
        </div>
        <div className="flex gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
            <Switch checked={engineEnabled} disabled={pending} onCheckedChange={toggleEngine} aria-label={eleven ? "Bật tab giọng ElevenLabs" : "Bật tab giọng CIT"} />
            {engineEnabled ? "Đang bật" : "Đang tắt"}
          </label>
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
      {!engineEnabled && <p className="text-xs text-muted-foreground">Nguồn giọng đang tắt. Bật lại để dùng các giọng đã chọn; trạng thái từng giọng vẫn được giữ.</p>}
      {eleven && (
        <>
          {isAdmin && (
            <form className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3 sm:flex-row sm:items-end" onSubmit={importVoice}>
              <div className="min-w-0 flex-1 space-y-1.5">
                <label htmlFor="eleven-voice-id" className="text-xs font-medium">Thêm voice theo ID</label>
                <input
                  id="eleven-voice-id"
                  value={voiceId}
                  onChange={(event) => setVoiceId(event.target.value)}
                  placeholder="Ví dụ: Hq7udsaTAvCBrAg8DSP2"
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  maxLength={200}
                  disabled={pending}
                  aria-describedby="eleven-voice-id-help"
                />
                <p id="eleven-voice-id-help" className="text-xs text-muted-foreground">Voice sẽ được thêm vào catalog, đánh sao và bật cho tài khoản này.</p>
              </div>
              <Button type="submit" variant="outline" size="sm" disabled={pending || !voiceId.trim()}>
                {pending && <LoaderCircle className="mr-1.5 size-4 animate-spin" />}
                Thêm voice
              </Button>
            </form>
          )}
          <div className="inline-flex self-start rounded-lg border border-border bg-muted/40 p-1">
          {(["en", "vi"] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l)}
              className={`min-h-[32px] cursor-pointer rounded-md px-3 text-xs font-medium ${lang === l ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
            >
              {l === "en" ? "Tiếng Anh" : "Tiếng Việt"}
            </button>
          ))}
          </div>
        </>
      )}
      {msg && (
        <p className="text-xs text-muted-foreground" role="status">
          {msg}
        </p>
      )}
      {voices.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Chưa có giọng nào. Quản trị viên cần bấm &quot;Đồng bộ giọng&quot;{eleven ? " (cần ELEVENLABS_API_KEY)" : " khi dịch vụ CIT đang chạy"}.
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
                      disabled={pending || !engineEnabled || !isEnabled(v.id)}
                      onChange={() => setPref((p) => ({ ...p, defaultVoiceId: v.id }))}
                    />
                    <span className="truncate">
                      {v.name}
                      {v.region ? (
                        <span className="text-xs text-muted-foreground"> · {v.region}</span>
                      ) : null}
                    </span>
                  </label>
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
                  <Switch
                    checked={isEnabled(v.id)}
                    disabled={pending}
                    onCheckedChange={(checked) => toggleVoice(v.id, checked)}
                    aria-label={`Bật giọng ${v.name}`}
                  />
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
