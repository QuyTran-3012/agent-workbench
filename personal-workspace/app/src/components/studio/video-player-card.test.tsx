import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import type { VideoPlayerData } from "@/modules/studio/demo-actions"
import { VideoPlayerCard } from "./video-player-card"

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}))

let capturedPlayerProps: Record<string, unknown> | null = null

vi.mock("next/dynamic", () => ({
  default: () => {
    return function MockRemotionPlayer(props: Record<string, unknown>) {
      capturedPlayerProps = props
      return <div data-testid="remotion-player">Remotion Player Mock</div>
    }
  },
}))

describe("VideoPlayerCard old demo selection & view resilience", () => {
  const basePlayerData: VideoPlayerData = {
    eligibility: {
      ok: true,
      snapshotHash: "hash-123",
      totalDurationMs: 15000,
    },
    latestDemo: null,
    demoHistory: [],
    scenesForPlayer: [
      {
        sceneId: "s1",
        position: 1,
        durationInFrames: 150,
        clipUrl: "/api/studio/clips/c1",
      },
      {
        sceneId: "s2",
        position: 2,
        durationInFrames: 300,
        clipUrl: "/api/studio/clips/c2",
      },
    ],
    aspect: "16:9",
    width: 1280,
    height: 720,
    fps: 30,
    totalFrames: 450,
  }

  it("allows viewing and downloading older completed demo when a new render is currently queued or running", () => {
    const olderCompletedDemo = {
      id: "demo-v1",
      jobId: "job-1",
      version: 1,
      status: "completed",
      progress: 100,
      sizeBytes: 5_242_880,
      durationSeconds: 15.0,
      error: null,
      isStale: true,
      staleReason: "hash_mismatch" as const,
      createdAt: new Date("2026-11-13T10:00:00Z"),
      finishedAt: new Date("2026-11-13T10:01:00Z"),
    }

    const currentRunningDemo = {
      id: "demo-v2",
      jobId: "job-2",
      version: 2,
      status: "rendering",
      progress: 45,
      sizeBytes: null,
      durationSeconds: null,
      error: null,
      isStale: false,
      staleReason: null,
      createdAt: new Date("2026-11-13T10:05:00Z"),
      finishedAt: null,
    }

    const playerData: VideoPlayerData = {
      ...basePlayerData,
      latestDemo: currentRunningDemo,
      demoHistory: [currentRunningDemo, olderCompletedDemo],
    }

    const html = renderToString(
      <VideoPlayerCard
        videoId="video-1"
        videoName="Video Thử Nghiệm"
        playerData={playerData}
        locale="vi"
      />
    )

    // 1. Shows running status & progress for the active render
    expect(html).toContain("Đang render 45%")
    expect(html).toContain("Hủy Render")

    // 2. Tab switcher between Player and Rendered Output is AVAILABLE because older completed demo exists
    expect(html).toContain("Xem bản ghép (Player)")
    expect(html).toContain("Xem video đã render")

    // 3. Helpful notification linking to previous completed demo
    expect(html).toContain("Có bản demo v1 đã hoàn thành trước đó")
  })

  it("allows selecting and downloading previous completed demos when new render failed", () => {
    const demoV1 = {
      id: "demo-v1",
      jobId: "job-1",
      version: 1,
      status: "completed",
      progress: 100,
      sizeBytes: 5_000_000,
      durationSeconds: 15.0,
      error: null,
      isStale: true,
      staleReason: "hash_mismatch" as const,
      createdAt: new Date("2026-11-13T09:00:00Z"),
      finishedAt: new Date("2026-11-13T09:01:00Z"),
    }

    const demoV2 = {
      id: "demo-v2",
      jobId: "job-2",
      version: 2,
      status: "completed",
      progress: 100,
      sizeBytes: 6_000_000,
      durationSeconds: 15.0,
      error: null,
      isStale: true,
      staleReason: "hash_mismatch" as const,
      createdAt: new Date("2026-11-13T09:30:00Z"),
      finishedAt: new Date("2026-11-13T09:31:00Z"),
    }

    const failedRenderV3 = {
      id: "demo-v3",
      jobId: "job-3",
      version: 3,
      status: "failed",
      progress: 20,
      sizeBytes: null,
      durationSeconds: null,
      error: "COMPOSITOR_TIMEOUT",
      isStale: false,
      staleReason: null,
      createdAt: new Date("2026-11-13T10:00:00Z"),
      finishedAt: new Date("2026-11-13T10:01:30Z"),
    }

    const playerData: VideoPlayerData = {
      ...basePlayerData,
      latestDemo: failedRenderV3,
      demoHistory: [failedRenderV3, demoV2, demoV1],
    }

    const html = renderToString(
      <VideoPlayerCard
        videoId="video-1"
        videoName="Video Thử Nghiệm"
        playerData={playerData}
        locale="vi"
      />
    )

    // 1. Shows error banner and retry button for the failed render
    expect(html).toContain("Render demo không thành công")
    expect(html).toContain("COMPOSITOR_TIMEOUT")
    expect(html).toContain("Thử lại render demo")

    // 2. Tab switcher remains available to watch completed demos
    expect(html).toContain("Xem video đã render")

    // 3. Shows note about completed demo availability
    expect(html).toContain("Có bản demo v2 đã hoàn thành trước đó")
  })

  it("allows viewing older completed demos when render was cancelled", () => {
    const demoV1 = {
      id: "demo-v1",
      jobId: "job-1",
      version: 1,
      status: "completed",
      progress: 100,
      sizeBytes: 5_000_000,
      durationSeconds: 15.0,
      error: null,
      isStale: false,
      staleReason: null,
      createdAt: new Date("2026-11-13T09:00:00Z"),
      finishedAt: new Date("2026-11-13T09:01:00Z"),
    }

    const cancelledRenderV2 = {
      id: "demo-v2",
      jobId: "job-2",
      version: 2,
      status: "cancelled",
      progress: 10,
      sizeBytes: null,
      durationSeconds: null,
      error: "Cancelled by user",
      isStale: false,
      staleReason: null,
      createdAt: new Date("2026-11-13T10:00:00Z"),
      finishedAt: new Date("2026-11-13T10:00:30Z"),
    }

    const playerData: VideoPlayerData = {
      ...basePlayerData,
      latestDemo: cancelledRenderV2,
      demoHistory: [cancelledRenderV2, demoV1],
    }

    const html = renderToString(
      <VideoPlayerCard
        videoId="video-1"
        videoName="Video Thử Nghiệm"
        playerData={playerData}
        locale="vi"
      />
    )

    // 1. Shows cancelled badge
    expect(html).toContain("Đã hủy")

    // 2. Tab switcher is available
    expect(html).toContain("Xem video đã render")
  })

  it("passes subtitles and scene captions to RemotionPlayer inputProps", () => {
    const playerData: VideoPlayerData = {
      ...basePlayerData,
      subtitles: true,
      scenesForPlayer: [
        {
          sceneId: "s1",
          position: 1,
          durationInFrames: 150,
          clipUrl: "/api/studio/clips/c1",
          captions: [{ text: "Xin chào", startMs: 500, endMs: 2000 }],
        },
      ],
    }

    renderToString(
      <VideoPlayerCard
        videoId="video-1"
        videoName="Video Thử Nghiệm"
        playerData={playerData}
        locale="vi"
      />
    )

    expect(capturedPlayerProps).not.toBeNull()
    const inputProps = (capturedPlayerProps as unknown as { inputProps?: Record<string, unknown> })
      ?.inputProps
    expect(inputProps).toBeDefined()
    expect(inputProps?.subtitles).toBe(true)
    expect(inputProps?.scenes).toEqual([
      expect.objectContaining({
        sceneId: "s1",
        captions: [{ text: "Xin chào", startMs: 500, endMs: 2000 }],
      }),
    ])
  })

  it("passes audioUrl and audioOffsetFrames to Player when present", () => {
    const playerData: VideoPlayerData = {
      ...basePlayerData,
      scenesForPlayer: [
        {
          sceneId: "s1",
          position: 1,
          durationInFrames: 150,
          clipUrl: "/api/studio/clips/c1",
          audioUrl: "/api/studio/assets/asset-audio-1",
          audioOffsetFrames: 15,
        },
      ],
    }

    renderToString(
      <VideoPlayerCard
        videoId="video-1"
        videoName="Video Thử Nghiệm"
        playerData={playerData}
        locale="vi"
      />
    )

    const inputProps = (capturedPlayerProps as unknown as { inputProps?: Record<string, unknown> })
      ?.inputProps
    expect(inputProps?.scenes).toEqual([
      expect.objectContaining({
        sceneId: "s1",
        audioUrl: "/api/studio/assets/asset-audio-1",
        audioOffsetFrames: 15,
      }),
    ])
  })

  it("renders warning for NEEDS_AUDIO error code", () => {
    const playerData: VideoPlayerData = {
      ...basePlayerData,
      eligibility: {
        ok: false,
        error: {
          code: "NEEDS_AUDIO",
          position: 2,
          sceneId: "s2",
        },
      },
    }

    const htmlVi = renderToString(
      <VideoPlayerCard
        videoId="video-1"
        videoName="Video Thử Nghiệm"
        playerData={playerData}
        locale="vi"
      />
    )
    expect(htmlVi).toContain("Cảnh số 2 có lời thoại nhưng chưa có giọng đọc hoặc giọng đã cũ.")

    const htmlEn = renderToString(
      <VideoPlayerCard
        videoId="video-1"
        videoName="Test Video"
        playerData={playerData}
        locale="en"
      />
    )
    expect(htmlEn).toContain("Scene 2 has dialogue but is missing current voice audio.")
  })
})
