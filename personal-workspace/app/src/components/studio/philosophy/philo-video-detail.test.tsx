import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { buildTiktokCaption } from "@/modules/studio/philosophy/caption"
import type { PhiloDetailData, PhiloSceneView } from "@/modules/studio/philosophy/player-data"
import { PhiloVideoDetail } from "./philo-video-detail"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("next/dynamic", () => ({ default: () => () => <div>player</div> }))
vi.mock("@/modules/studio/demo-actions", () => ({ requestDemoRender: vi.fn(), cancelDemoRender: vi.fn() }))
vi.mock("@/modules/studio/philosophy/media-actions", () => ({
  addPhiloSceneAction: vi.fn(),
  deletePhiloSceneAction: vi.fn(),
  removeMusicAction: vi.fn(),
  reorderPhiloScenesAction: vi.fn(),
  selectMusicTrackAction: vi.fn(),
  setMusicVolumeAction: vi.fn(),
  setSceneTransitionAction: vi.fn(),
  setVideoLayoutAction: vi.fn(),
  setVideoTransitionAction: vi.fn(),
  updatePhiloSceneAction: vi.fn(),
  uploadMusicAction: vi.fn(),
  uploadSceneImageAction: vi.fn(),
}))
vi.mock("@/modules/studio/philosophy/tts-actions", () => ({ requestTtsAction: vi.fn() }))

const tiktok = {
  opening: "Mở đầu",
  body: ["Thân một", "Thân hai"],
  takeaway: "Ý chính",
  question: "Bạn nghĩ sao",
  hashtags: ["#TriET", "#Tra", "#Song", "#Hoc"],
}

const scene = (over: Partial<PhiloSceneView> = {}): PhiloSceneView => ({
  styleId: null,
  id: "s1",
  position: 0,
  name: "Cảnh một",
  narration: "Lời đọc của cảnh",
  visual: "Tách trà",
  quotes: [],
  motion: { zoom: [1, 1.08], pan: "none", tick: false },
  tailFrames: null,
  imageAssetId: "img",
  imageStale: false,
  imageCreatedAt: null,
  imageHistory: [],
  hasAudio: true,
  audioUrl: "/api/studio/assets/a1",
  audioCues: [],
  audioFresh: true,
  audioDurationMs: 1000,
  ...over,
})

const data = (over: Partial<PhiloDetailData> = {}): PhiloDetailData => ({
  video: { id: "v1", name: "Video 1", status: "awaiting_review", voiceId: "v", voiceName: "Giọng A", voiceSpeed: 0.95, language: "vi", idea: "Ý tưởng", sourceKind: "idea", targetSeconds: null, aspect: "9:16", style: "", styleId: null, layout: "fullbleed", outroAssetId: "o1", outroEnabled: true, musicAssetId: null, musicVolume: 0.22, meta: { title: "Tiêu đề", tiktok } },
  scenes: [scene()],
  stage: "ready",
  activeJob: null,
  lastJobError: null,
  demos: [],
  playerProps: null,
  ...over,
})

const html = (d: PhiloDetailData) => renderToString(<PhiloVideoDetail data={d} />)

describe("PhiloVideoDetail", () => {
  it("shows a previous CIT failure only when no job is active", () => {
    expect(html(data({ lastJobError: "CIT_UNAVAILABLE" }))).toContain("Lần đọc giọng trước")
    expect(html(data({
      lastJobError: "CIT_UNAVAILABLE",
      activeJob: { id: "retry", type: "philo_tts", status: "queued", lastLog: null, progress: null },
    }))).not.toContain('role="alert"')
  })

  it("flags a scene with stale audio", () => {
    expect(html(data({ scenes: [scene({ audioFresh: false })], stage: "preparing" }))).toContain("Cần đọc lại")
    expect(html(data())).not.toContain("Cần đọc lại")
  })

  it("shows enabled voices from other languages with a disabled explanation", () => {
    const v = (id: string, language: string) => ({ id, name: `Giọng ${id}`, gender: "male", language, engine: "vieneu", region: null, description: null })
    const out = renderToString(<PhiloVideoDetail data={data()} voices={[v("a", "vi"), v("b", "en")]} />)
    expect(out).toContain("Giọng a")
    expect(out).toContain("Giọng b")
    expect(out).toContain("khác ngôn ngữ video")
    expect(out).toMatch(/<option value="b" disabled=""/)
    expect(out).toContain('value="0.95"')
  })

  it("shows an error for a quote missing from the narration", () => {
    const d = data({ scenes: [scene({ quotes: [{ text: "Câu lạ hoắc", status: "composed" }] })] })
    expect(html(d)).toContain("Câu trích dẫn không có trong lời đọc")
  })

  it("disables Render until the stage is ready", () => {
    const btn = (s: string) => html(data({ stage: s as never })).match(/<button[^>]*>(?:(?!<\/button>).)*Render<\/button>/)?.[0] ?? ""
    expect(btn("preparing")).toMatch(/ disabled(=|>| )/)
    expect(btn("ready")).not.toMatch(/ disabled(=|>| )/)
  })

  it("shows the exact caption and a copy button", () => {
    const out = html(data())
    expect(out).toContain(buildTiktokCaption(tiktok, { hasUnverifiedQuote: false }).replace(/\n/g, "\n"))
    expect(out).toContain("Chép caption")
  })

  it("shows a TikTok prepare button without starting a posting script", () => {
    const out = html(data())
    expect(out).toContain("Thêm tài khoản TikTok để đăng")
    expect(out).toContain("chưa mở script thao tác đăng")
  })
  it("shows a preview before image generation, and separates actual from current inputs", () => {
    const empty = html(data({ scenes: [scene({ imageAssetId: null })] }))
    expect(empty).toContain("Prompt dự kiến — từ mô tả đã lưu")
    expect(empty).toContain("Sao chép prompt")
    expect(empty).not.toContain("Prompt thực tế — ảnh hiện tại")
    const recorded = html(data({ scenes: [scene({ visual: "new visual", imagePrompt: "original image request" })] }))
    expect(recorded).toContain("original image request")
    expect(recorded).toContain("new visual")
    expect(recorded).toContain("Prompt thực tế — ảnh hiện tại")
    expect(html(data())).toContain("Chưa ghi nhận prompt gốc")
  })

  it("renders StylePicker when styles, moods, and presets are provided", () => {
    const s = {
      id: "S01",
      name: "Bright Cinematic 2D",
      category: "illustration",
      detailsStyle: "Minh họa",
      suitableFor: ["Triết học"],
      palette: ["#164A5A"],
      previewImage: "/style-presets/S01.jpg",
      masterPrompt: "prompt",
      negativePrompt: null,
      lighting: null,
      composition: null,
      sourceLabel: "Thư viện hiện có",
    }
    const m = {
      id: "avlib-mood-m001",
      slug: "avlib-m001-peaceful",
      name: "Peaceful",
      groupName: "Positive",
      descriptionVi: "Bình yên",
      keywordsEn: ["calm"],
      pacing: "slow",
      musicDirection: "acoustic",
      suitableFor: ["lifestyle"],
      moodPromptEn: "peaceful tone",
      sourceImagePath: "images/moods/M001.jpg",
      previewImage: "/style-presets/avlib-mood-m001.jpg",
      sourceLabel: "Thư viện nhập (M001)",
    }
    const p = {
      id: "avlib-preset-p001",
      slug: "avlib-p001-preset",
      name: "Pastel Romance",
      styleId: "S01",
      moodId: "avlib-mood-m001",
      descriptionVi: "Mô tả preset",
      suitableFor: ["Tình yêu"],
      paletteDescription: "pastel",
      lighting: "soft",
      cameraMotion: "pan",
      texture: "bloom",
      pacing: "soft",
      musicDirection: "piano",
      promptEn: "prompt",
      negativePromptEn: null,
      recommendedShotSeconds: "5-10",
      recommendedVideoSeconds: "30-600",
      aspectRatios: ["9:16"],
      sourceImagePath: "images/presets/P001.jpg",
      previewImage: "/style-presets/avlib-preset-p001.jpg",
      sourceLabel: "Thư viện nhập (P001)",
    }

    const out = renderToString(
      <PhiloVideoDetail
        data={data({ video: { ...data().video, styleId: "S01" } })}
        styles={[s]}
        moods={[m]}
        presets={[p]}
      />
    )
    expect(out).toContain("Style ảnh:")
    expect(out).toContain("Bright Cinematic 2D")
  })

  it("shows video transition picker and renders scene transition picker only after the first scene", () => {
    const firstSceneHtml = html(
      data({
        video: { ...data().video, transition: "slide" },
        scenes: [scene({ id: "s1", position: 0 }), scene({ id: "s2", position: 1 })],
      })
    )
    expect(firstSceneHtml).toContain("Chuyển cảnh:")
    expect(firstSceneHtml).toContain("Trượt ngang")

    const firstCardStart = firstSceneHtml.indexOf('data-scene-id="s1"')
    expect(firstCardStart).toBeGreaterThan(-1)
    expect(firstSceneHtml.slice(firstCardStart)).not.toContain('data-slot="transition-picker"')

    const secondSceneHtml = html(
      data({
        video: { ...data().video, transition: "slide" },
        scenes: [scene({ id: "s2", position: 1, transition: null })],
      })
    )
    const secondCardStart = secondSceneHtml.indexOf('data-scene-id="s2"')
    expect(secondCardStart).toBeGreaterThan(-1)
    expect(secondSceneHtml.slice(secondCardStart)).toContain('data-slot="transition-picker"')
    expect(secondSceneHtml.slice(secondCardStart)).toContain("Trượt ngang")
  })
})
