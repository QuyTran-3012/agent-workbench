import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { VoiceSettings } from "./voice-settings"
import { VoicePicker } from "./voice-picker"

vi.mock("@/modules/studio/philosophy/voices-actions", () => ({
  saveVoicePreferenceAction: vi.fn(), setVoiceEnabledAction: vi.fn(), setVoiceEngineEnabledAction: vi.fn(), syncVoicesAction: vi.fn(), syncElevenVoicesAction: vi.fn(),
  importElevenVoiceAction: vi.fn(),
}))

const voices = ["vieneu", "elevenlabs"].map((engine) => ({ id: engine, name: engine, engine, language: "en", gender: "male", region: null, description: null }))
describe("voice visibility controls", () => {
  it.each(["vieneu", "elevenlabs"] as const)("has a source toggle and individual voice toggle for %s", (engine) => {
    const html = renderToString(<VoiceSettings engine={engine} voices={voices} isAdmin={false} preference={{ defaultVoiceId: null, defaultSpeed: 1, favorites: [], enabledVoiceIds: [], enabledVoiceEngines: [] }} />)
    expect(html).toContain(engine === "vieneu" ? "Bật tab giọng CIT" : "Bật tab giọng ElevenLabs")
    expect(html).toContain(`Bật giọng ${engine}`)
    expect(html).toContain("Nguồn giọng đang tắt")
    expect((html.match(/role="switch"/g) ?? []).length).toBe(2)
  })
  it("shows the admin import-by-ID form for ElevenLabs", () => {
    const html = renderToString(<VoiceSettings engine="elevenlabs" voices={voices} isAdmin preference={{ defaultVoiceId: null, defaultSpeed: 1, favorites: [], enabledVoiceIds: [], enabledVoiceEngines: [] }} />)
    expect(html).toContain("Thêm voice theo ID")
    expect(html).toContain("Hq7udsaTAvCBrAg8DSP2")
  })
  it("keeps an old selection visible but hides it from selectable options", () => {
    const html = renderToString(<VoicePicker id="v" voices={[]} value="old" fallbackLabel="Old voice" placeholder="Choose" onChange={() => {}} />)
    expect(html).toMatch(/<option[^>]*value="old"[^>]*disabled=""[^>]*hidden=""/)
    expect(html).toContain("Old voice")
  })
})
