import { describe, expect, it, vi } from "vitest"

import {
  CitError,
  citBaseUrl,
  fetchCitPreview,
  fetchCitVoices,
  generateWithSubtitles,
} from "./cit-client"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
const asFetch = (fn: unknown) => fn as typeof fetch
const input = { text: "Xin chào", voiceId: "Thiện Minh", speed: 0.95 }

describe("cit-client", () => {
  it("defaults the base URL", () => {
    expect(citBaseUrl()).toBe("http://127.0.0.1:8001")
  })

  it("maps a connection failure to CIT_UNAVAILABLE", async () => {
    const f = vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED"))
    await expect(generateWithSubtitles(input, asFetch(f))).rejects.toMatchObject({
      code: "CIT_UNAVAILABLE",
    })
  })

  it("maps HTTP 500 to CIT_HTTP_500", async () => {
    const f = vi.fn().mockResolvedValue(new Response("boom", { status: 500 }))
    const err = await generateWithSubtitles(input, asFetch(f)).catch((e) => e)
    expect(err).toBeInstanceOf(CitError)
    expect(err.code).toBe("CIT_HTTP_500")
  })

  it("rejects a response without cues as CIT_BAD_RESPONSE", async () => {
    const f = vi
      .fn()
      .mockResolvedValue(json({ audio_base64: "AAAA", format: "mp3", duration_seconds: 1 }))
    await expect(generateWithSubtitles(input, asFetch(f))).rejects.toMatchObject({
      code: "CIT_BAD_RESPONSE",
    })
  })

  it("sends voice_id, speed and format mp3, and decodes the audio", async () => {
    const f = vi.fn().mockResolvedValue(
      json({
        audio_base64: Buffer.from("abc").toString("base64"),
        format: "mp3",
        duration_seconds: 1.5,
        cues: [{ start: 0, end: 1.5, text: "Xin chào" }],
      })
    )
    const out = await generateWithSubtitles(input, asFetch(f))
    const [url, init] = f.mock.calls[0]
    expect(url).toBe("http://127.0.0.1:8001/api/tts/generate-with-subtitles")
    expect(JSON.parse(init.body)).toEqual({
      text: "Xin chào",
      voice_id: "Thiện Minh",
      speed: 0.95,
      format: "mp3",
    })
    expect(out.audio.toString()).toBe("abc")
    expect(out.durationSeconds).toBe(1.5)
    expect(out.cues).toHaveLength(1)
  })

  it("parses /voices and rejects a bad shape", async () => {
    const ok = vi.fn().mockResolvedValue(
      json([{ id: "Thiện Minh", name: "Thiện Minh", gender: "male", region: "North", featured: true }])
    )
    expect(await fetchCitVoices(asFetch(ok))).toHaveLength(1)
    const bad = vi.fn().mockResolvedValue(json({ nope: 1 }))
    await expect(fetchCitVoices(asFetch(bad))).rejects.toMatchObject({ code: "CIT_BAD_RESPONSE" })
  })

  it("encodes the voice id in the preview URL", async () => {
    const f = vi.fn().mockResolvedValue(new Response("x"))
    await fetchCitPreview("Mỹ Duyên", asFetch(f))
    expect(f.mock.calls[0][0]).toBe(
      `http://127.0.0.1:8001/api/voices/preview?voice_id=${encodeURIComponent("Mỹ Duyên")}`
    )
  })
})
