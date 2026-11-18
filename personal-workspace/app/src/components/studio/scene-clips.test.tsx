import { describe, expect, it, vi } from "vitest"
import React from "react"
import { renderToString } from "react-dom/server"

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}))

vi.mock("@/modules/studio/clip-actions", () => ({
  selectClip: vi.fn(),
  regenerateScene: vi.fn(),
  sendToMuse: vi.fn(),
  setVideoMuseAccount: vi.fn(),
}))

import { SceneClips } from "./scene-clips"
import { SceneCard } from "./scene-card"

const sampleClips = [
  {
    id: "clip-v2",
    version: 2,
    width: 1280,
    height: 720,
    sizeBytes: 1000,
    genMs: 12000,
    attempts: 1,
    orientationWarning: false,
    createdAt: new Date("2026-11-10T10:00:00Z"),
    accountName: "Muse A",
  },
  {
    id: "clip-v1",
    version: 1,
    width: 1280,
    height: 720,
    sizeBytes: 900,
    genMs: 10000,
    attempts: 1,
    orientationWarning: false,
    createdAt: new Date("2026-11-10T09:00:00Z"),
    accountName: "Muse A",
  },
]

describe("SceneClips & SceneCard isDirty lock", () => {
  it("shows the actual prompt for the selected version and marks older unknown prompts", () => {
    const clips = sampleClips.map((c) => ({ ...c, sentPrompt: c.version === 2 ? "sent request v2" : null }))
    const html = (selectedClipId: string) => renderToString(<SceneClips sceneId="s" videoId="v" clips={clips} selectedClipId={selectedClipId} clipState="ok" locale="vi" />)
    expect(html("clip-v2")).toContain("sent request v2")
    expect(html("clip-v2")).toContain("Prompt thực tế — clip v2")
    expect(html("clip-v1")).not.toContain("sent request v2")
    expect(html("clip-v1")).toContain("Chưa ghi nhận prompt gốc")
  })
  it("disables clip version buttons, disables regenerate button, and shows save hint when isDirty is true (vi & en)", () => {
    const htmlVi = renderToString(
      React.createElement(SceneClips, {
        sceneId: "scene-1",
        videoId: "video-1",
        clips: sampleClips,
        selectedClipId: "clip-v2",
        clipState: "ok",
        locale: "vi",
        isDirty: true,
      })
    )

    expect(htmlVi).toContain("Lưu cảnh trước khi chọn phiên bản")
    // Regenerate button and version buttons must all carry disabled attribute
    const disabledButtons = htmlVi.match(/<button[^>]*disabled=""[^>]*>/g) ?? []
    // 1 Regenerate button + 2 version buttons = 3 disabled buttons
    expect(disabledButtons.length).toBe(3)

    const htmlEn = renderToString(
      React.createElement(SceneClips, {
        sceneId: "scene-1",
        videoId: "video-1",
        clips: sampleClips,
        selectedClipId: "clip-v2",
        clipState: "ok",
        locale: "en",
        isDirty: true,
      })
    )
    expect(htmlEn).toContain("Save scenes before selecting a clip version")
  })

  it("allows clip selection and regenerate when isDirty is false and forwards isDirty through SceneCard", () => {
    const htmlClean = renderToString(
      React.createElement(SceneClips, {
        sceneId: "scene-1",
        videoId: "video-1",
        clips: sampleClips,
        selectedClipId: "clip-v2",
        clipState: "ok",
        locale: "vi",
        isDirty: false,
      })
    )
    expect(htmlClean).not.toContain("Lưu cảnh trước khi chọn phiên bản")
    const disabledButtonsClean =
      htmlClean.match(/<button[^>]*disabled=""[^>]*>/g) ?? []
    expect(disabledButtonsClean.length).toBe(0)

    const cardDirtyHtml = renderToString(
      React.createElement(SceneCard, {
        scene: {
          id: "scene-1",
          position: 0,
          duration: 10,
          action: "Hero walks into rain",
          characterIds: [],
          settingId: null,
          dialogue: [],
          clips: sampleClips,
          selectedClipId: "clip-v2",
          clipState: "ok",
        },
        index: 0,
        locale: "vi",
        availableCharacters: [],
        availableSettings: [],
        videoLanguage: "vi",
        videoStyle: "cinematic",
        videoAspect: "16:9",
        videoId: "video-1",
        isDirty: true,
        onChange: vi.fn(),
        onDelete: vi.fn(),
      })
    )
    expect(cardDirtyHtml).toContain("Lưu cảnh trước khi chọn phiên bản")
  })
})
