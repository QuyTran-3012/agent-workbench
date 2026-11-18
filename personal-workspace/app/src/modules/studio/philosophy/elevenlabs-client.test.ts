import { describe, expect, it, vi } from "vitest"
import { alignmentToCues, fetchElevenCollection, fetchElevenLibraryVoice, generateElevenWithSubtitles } from "./elevenlabs-client"

describe("generateElevenWithSubtitles", () => {
  it("sends explicit voice settings with the clamped speed", async () => {
    process.env.ELEVENLABS_API_KEY = "test-key"
    const body = { audio_base64: "AA==", alignment: { characters: ["a"], character_start_times_seconds: [0], character_end_times_seconds: [1] } }
    const f = vi.fn(async () => new Response(JSON.stringify(body)))
    await generateElevenWithSubtitles({ text: "a", voiceId: "v", speed: 5 }, f as unknown as typeof fetch)
    const sent = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(sent.voice_settings).toEqual({ stability: 0.6, similarity_boost: 0.8, style: 0, use_speaker_boost: true, speed: 1.2 })
  })
})

describe("alignmentToCues", () => {
  it("splits sentences and keeps the text intact", () => {
    const text = "Hi there. How are you?"
    const chars = [...text]
    const a = {
      characters: chars,
      character_start_times_seconds: chars.map((_, i) => i * 0.1),
      character_end_times_seconds: chars.map((_, i) => i * 0.1 + 0.1),
    }
    const cues = alignmentToCues(a)
    expect(cues.map((c) => c.text)).toEqual(["Hi there.", " How are you?"])
    expect(cues.map((c) => c.text).join("")).toBe(text)
    expect(cues[0].start).toBe(0)
  })
})

describe("fetchElevenLibraryVoice", () => {
  it("requests a shared voice by its exact ID", async () => {
    process.env.ELEVENLABS_API_KEY = "test-key"
    const f = vi.fn(async (url: string) => {
      if (url.includes("/voices/Hq7udsaTAvCBrAg8DSP2")) return new Response("not found", { status: 400 })
      expect(url).toContain("search=Hq7udsaTAvCBrAg8DSP2")
      return new Response(JSON.stringify({ voices: [{
        voice_id: "Hq7udsaTAvCBrAg8DSP2",
        public_owner_id: "owner-1",
        name: "Imported voice",
        language: "en",
        gender: "female",
        description: "A shared voice",
        preview_url: "https://example.test/preview.mp3",
      }] }))
    })
    await expect(fetchElevenLibraryVoice("Hq7udsaTAvCBrAg8DSP2", f as unknown as typeof fetch)).resolves.toMatchObject({
      id: "Hq7udsaTAvCBrAg8DSP2",
      ownerId: "owner-1",
      language: "en",
      gender: "female",
    })
  })

  it("normalizes regional language labels to the supported settings tabs", async () => {
    process.env.ELEVENLABS_API_KEY = "test-key"
    const f = vi.fn(async () => new Response(JSON.stringify({
      voice_id: "regional", name: "Vietnamese voice", labels: { language: "vi-VN", gender: "female" }, sharing: { public_owner_id: "owner-1" },
    })))
    await expect(fetchElevenLibraryVoice("regional", f as unknown as typeof fetch)).resolves.toMatchObject({ language: "vi" })
  })
})

describe("fetchElevenCollection", () => {
  it("resolves Youtube by title and reads voices from the collection endpoint", async () => {
    process.env.ELEVENLABS_API_KEY = "test-key"
    const f = vi.fn(async (url: string) => {
      if (url.endsWith("/voices/collections")) return new Response(JSON.stringify({ collections: [{ collection_id: "collection-1", title: "Youtube" }] }))
      expect(url).toContain("/v2/voices?")
      expect(url).toContain("collection_id=collection-1")
      return new Response(JSON.stringify({
        voices: [{ voice_id: "voice-1", name: "Voice 1", labels: { language: "vi", gender: "female" }, description: null }],
        has_more: false,
        next_page_token: null,
      }))
    })
    await expect(fetchElevenCollection({ title: "youtube", limit: 100 }, f as unknown as typeof fetch)).resolves.toMatchObject([
      { id: "voice-1", language: "vi", gender: "female" },
    ])
  })
})
