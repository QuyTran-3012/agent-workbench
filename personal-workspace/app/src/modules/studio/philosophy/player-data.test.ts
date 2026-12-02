import { describe, expect, it } from "vitest"
import { computeAudioTextHash } from "./audio-hash"
import { getPhiloDetailData, getPhiloPlayerData, philoStage } from "./player-data"

const video = { status: "awaiting_review", voiceId: "v1", voiceSpeed: 1 }
const hash = (narration: string) =>
  computeAudioTextHash({ engine: "vieneu", voiceId: "v1", speed: 1, narration })
const scene = (narration: string, hashOf = narration) => ({
  narration,
  imageAssetId: "img",
  audioAssetId: "aud",
  audioTextHash: hash(hashOf),
})

describe("philoStage", () => {
  it("is ready when every scene has an image and fresh audio", () => {
    expect(philoStage(video, [scene("a"), scene("b")])).toBe("ready")
  })
  it("is preparing when one scene has stale audio", () => {
    expect(philoStage(video, [scene("a"), scene("b", "old")])).toBe("preparing")
  })
  it("is review before any asset exists, writing while the script job runs", () => {
    const bare = { narration: "a", imageAssetId: null, audioAssetId: null, audioTextHash: null }
    expect(philoStage(video, [bare])).toBe("review")
    expect(philoStage({ ...video, status: "writing_script" }, [])).toBe("writing")
  })
  it("reports rendering and rendered", () => {
    expect(philoStage({ ...video, rendering: true }, [scene("a")])).toBe("rendering")
    expect(philoStage({ ...video, hasCompletedRender: true }, [scene("a")])).toBe("rendered")
  })
  it("does not call a video ready or rendered when an image is stale", () => {
    expect(philoStage(video, [{ ...scene("a"), imageStale: true }])).toBe("preparing")
    expect(philoStage({ ...video, hasCompletedRender: true }, [{ ...scene("a"), imageStale: true }])).toBe("preparing")
  })
})

describe("getPhiloPlayerData", () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: "s1",
    position: 0,
    narration: "a",
    imageAssetId: "img",
    audioAssetId: "aud",
    audioTextHash: hash("a"),
    audioDurationMs: 1000,
    audioCues: [{ start: 0, end: 1, text: "a" }],
    tailFrames: null,
    motion: { zoom: [1, 1.1], pan: "none", tick: false },
    quotes: [],
    ...over,
  })
  const db = (scenes: unknown[]) =>
    ({ studioVideo: { findFirst: async () => ({ ...video, musicAssetId: "mus", scenes }) } }) as never

  it("builds asset URLs and frame counts", async () => {
    const p = await getPhiloPlayerData(db([row()]), "u", "v")
    expect(p?.scenes[0].imageUrl).toBe("/api/studio/assets/img")
    expect(p?.scenes[0].durationInFrames).toBe(6 + 30 + 15)
    expect(p?.musicUrl).toBe("/api/studio/assets/mus")
  })
  it("returns null when a scene lacks an image or has stale audio", async () => {
    expect(await getPhiloPlayerData(db([row({ imageAssetId: null })]), "u", "v")).toBeNull()
    expect(await getPhiloPlayerData(db([row({ audioTextHash: hash("old") })]), "u", "v")).toBeNull()
  })
  it("returns null when the saved image prompt differs from current visual", async () => {
    const tracked = row({ styleId: null, imageStyleKey: "", imagePrompt: "old", visual: "new" })
    expect(await getPhiloPlayerData(db([tracked]), "u", "v")).toBeNull()
  })
  it("resolves scene transitions using video default and per-scene overrides", async () => {
    const customDb = {
      studioVideo: {
        findFirst: async () => ({
          ...video,
          transition: "iris",
          musicAssetId: "mus",
          scenes: [
            row({ id: "s1", position: 0, transition: null }),
            row({ id: "s2", position: 1, transition: null }),
            row({ id: "s3", position: 2, transition: "slide" }),
          ],
        }),
      },
    } as never
    const p = await getPhiloPlayerData(customDb, "u", "v")
    expect(p?.scenes.map((s) => s.transition)).toEqual(["iris", "iris", "slide"])
  })
})

describe("getPhiloDetailData", () => {
  it("exposes parsed video transition and per-scene transitions with null fallback for bogus values", async () => {
    const db = {
      studioVideo: {
        findFirst: async () => ({
          id: "v1",
          name: "Video",
          pipeline: "philosophy",
          status: "awaiting_review",
          voiceId: "v1",
          voiceSpeed: 1,
          language: "vi",
          idea: "idea",
          sourceKind: "idea",
          targetSeconds: null,
          aspect: "9:16",
          style: "",
          musicAssetId: null,
          musicVolume: 0.22,
          styleId: null,
          layout: "fullbleed",
          transition: "slide",
          outroAssetId: null,
          outroEnabled: false,
          philoMeta: null,
          visualMoodId: null,
          visualPresetId: null,
          scenes: [
            {
              id: "s1",
              position: 0,
              name: "1",
              narration: "a",
              visual: "",
              quotes: [],
              motion: { zoom: [1, 1.08], pan: "none", tick: false },
              tailFrames: null,
              imageAssetId: "img",
              imageStyleKey: null,
              imagePrompt: null,
              imageHistory: [],
              audioAssetId: "aud",
              audioTextHash: hash("a"),
              audioCues: [{ start: 0, end: 1, text: "a" }],
              audioDurationMs: 1000,
              styleId: null,
              visualMoodId: null,
              visualPresetId: null,
              transition: null,
            },
            {
              id: "s2",
              position: 1,
              name: "2",
              narration: "b",
              visual: "",
              quotes: [],
              motion: { zoom: [1, 1.08], pan: "none", tick: false },
              tailFrames: null,
              imageAssetId: "img2",
              imageStyleKey: null,
              imagePrompt: null,
              imageHistory: [],
              audioAssetId: "aud2",
              audioTextHash: hash("b"),
              audioCues: [{ start: 0, end: 1, text: "b" }],
              audioDurationMs: 1000,
              styleId: null,
              visualMoodId: null,
              visualPresetId: null,
              transition: "iris",
            },
            {
              id: "s3",
              position: 2,
              name: "3",
              narration: "c",
              visual: "",
              quotes: [],
              motion: { zoom: [1, 1.08], pan: "none", tick: false },
              tailFrames: null,
              imageAssetId: "img3",
              imageStyleKey: null,
              imagePrompt: null,
              imageHistory: [],
              audioAssetId: "aud3",
              audioTextHash: hash("c"),
              audioCues: [{ start: 0, end: 1, text: "c" }],
              audioDurationMs: 1000,
              styleId: null,
              visualMoodId: null,
              visualPresetId: null,
              transition: "bogus",
            },
          ],
        }),
      },
      studioAsset: { findMany: async () => [] },
      studioVoice: { findUnique: async () => ({ name: "Voice 1" }) },
      studioJob: { findMany: async () => [] },
      studioDemoRender: { findMany: async () => [] },
    } as never

    const detail = await getPhiloDetailData(db, "u1", "v1")
    expect(detail?.video.transition).toBe("slide")
    expect(detail?.scenes.map((s) => s.transition)).toEqual([null, "iris", null])
    expect(detail?.playerProps?.scenes.map((s) => s.transition)).toEqual(["slide", "iris", "slide"])
  })
})
