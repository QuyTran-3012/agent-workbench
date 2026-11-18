import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { MuseAudioToggles } from "./muse-audio-toggles"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("@/modules/studio/muse/audio-options-actions", () => ({ setMuseAudioOptions: vi.fn() }))
vi.mock("@/modules/studio/philosophy/media-actions", () => ({ setPhiloVoiceAction: vi.fn() }))
vi.mock("@/modules/studio/philosophy/tts-actions", () => ({ requestTtsAction: vi.fn() }))

describe("Muse voice selection visibility", () => {
  it.each([false, true])("shows enabled voices even when voice merge is %s", (voiceMerge) => {
    const html = renderToString(<MuseAudioToggles videoId="v" noVoice subtitles={false} voiceMerge={voiceMerge} locale="vi" language="vi" voices={[
      { id: "english", name: "Enabled English Voice", engine: "elevenlabs", language: "en", gender: "male", region: null, description: null },
      { id: "vietnamese", name: "Enabled Vietnamese Voice", engine: "vieneu", language: "vi", gender: "female", region: null, description: null },
    ]} />)
    expect(html).toContain('id="muse-voice-v"')
    expect(html).toContain("Enabled English Voice")
    expect(html).toMatch(/<option value="english" disabled=""/)
    expect(html).toMatch(/<option value="vietnamese">/)
    expect(html).toContain("Luôn bật") // audio options are forced on since cbcea3b, so no "turn on" hint
  })
})
