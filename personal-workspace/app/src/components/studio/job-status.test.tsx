import { describe, expect, it, vi } from "vitest"
import React from "react"
import { renderToString } from "react-dom/server"

const mocks = vi.hoisted(() => ({
  sendToMuse: vi.fn(),
  rewriteScript: vi.fn(),
  cancelJob: vi.fn(),
  refresh: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: mocks.refresh,
  }),
}))

vi.mock("@/modules/studio/clip-actions", () => ({
  sendToMuse: mocks.sendToMuse,
}))

vi.mock("@/modules/studio/scene-actions", () => ({
  rewriteScript: mocks.rewriteScript,
  cancelJob: mocks.cancelJob,
}))

import { formatJobError, JobStatus, resendMuseForJob } from "./job-status"

describe("formatJobError", () => {
  it("maps real worker error codes correctly in vi and en", () => {
    // Muse error codes
    const dncVi = formatJobError("DELIVERY_NOT_CONFIRMED", "vi")
    expect(dncVi.text).toContain("Delivery not confirmed")
    expect(dncVi.showSettingsLink).toBe(true)

    const dncEn = formatJobError("DELIVERY_NOT_CONFIRMED", "en")
    expect(dncEn.text).toContain("Delivery not confirmed")
    expect(dncEn.showSettingsLink).toBe(true)

    const aafVi = formatJobError("ALL_ACCOUNTS_FAILED", "vi")
    expect(aafVi.text).toContain("Tất cả tài khoản Muse đều thất bại")
    expect(aafVi.showSettingsLink).toBe(true)

    const seVi = formatJobError("SESSION_EXPIRED", "vi")
    expect(seVi.text).toContain("Phiên đăng nhập Muse đã hết hạn")
    expect(seVi.showSettingsLink).toBe(true)

    const nmaVi = formatJobError("NO_MUSE_ACCOUNT", "vi")
    expect(nmaVi.text).toContain("Chưa có tài khoản Muse khả dụng")
    expect(nmaVi.showSettingsLink).toBe(true)

    const busyVi = formatJobError("PROFILE_BUSY", "vi")
    expect(busyVi.text).toContain("Tài khoản Muse đang bận")
    expect(busyVi.showSettingsLink).toBe(false)

    const notSentVi = formatJobError("NOT_SENT", "vi")
    expect(notSentVi.text).toContain("Không thể gửi prompt")
    expect(notSentVi.showSettingsLink).toBe(false)

    const staleVi = formatJobError("STALE", "vi")
    expect(staleVi.text).toContain("Tác vụ bị gián đoạn")
    expect(staleVi.showSettingsLink).toBe(false)

    const internalVi = formatJobError("INTERNAL", "vi")
    expect(internalVi.text).toContain("Lỗi hệ thống nội bộ")
    expect(internalVi.showSettingsLink).toBe(false)

    // AI error codes
    const nokeyVi = formatJobError("NO_AI_KEY", "vi")
    expect(nokeyVi.text).toContain("Chưa có API key")
    expect(nokeyVi.showSettingsLink).toBe(true)

    const badjsonVi = formatJobError("AI_BAD_JSON", "vi")
    expect(badjsonVi.text).toContain("kịch bản không hợp lệ")
    expect(badjsonVi.showSettingsLink).toBe(false)

    const http401Vi = formatJobError("AI_HTTP_401", "vi")
    expect(http401Vi.text).toContain("HTTP 401")
    expect(http401Vi.showSettingsLink).toBe(true)

    const http429Vi = formatJobError("AI_HTTP_429", "vi")
    expect(http429Vi.text).toContain("HTTP 429")
    expect(http429Vi.showSettingsLink).toBe(false)

    // Unknown code falls back to generic message
    const unknownVi = formatJobError("SOME_STRANGE_ERROR", "vi")
    expect(unknownVi.text).toContain("SOME_STRANGE_ERROR")
    expect(unknownVi.showSettingsLink).toBe(false)

    // Null/undefined falls back
    const nullVi = formatJobError(null, "vi")
    expect(nullVi.text).toContain("Đã xảy ra lỗi không xác định")
    expect(nullVi.showSettingsLink).toBe(false)
  })
})

describe("JobStatus component", () => {
  it("renders nothing for job succeeded (no spinner)", () => {
    const html = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "editing",
        latestJob: {
          id: "job-1",
          type: "muse_clips",
          status: "succeeded",
        },
        locale: "vi",
      })
    )
    expect(html).toBe("")
  })

  it("renders nothing for job cancelled (no spinner)", () => {
    const html = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "awaiting_review",
        latestJob: {
          id: "job-2",
          type: "muse_clips",
          status: "cancelled",
        },
        locale: "vi",
      })
    )
    expect(html).toBe("")
  })

  it("renders spinner when job is queued or running", () => {
    const htmlRunning = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "generating_clips",
        latestJob: {
          id: "job-3",
          type: "muse_clips",
          status: "running",
        },
        locale: "vi",
      })
    )
    expect(htmlRunning).toContain("animate-spin")
    expect(htmlRunning).toContain("Muse đang tạo video clip các cảnh")

    const htmlQueued = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "generating_clips",
        latestJob: {
          id: "job-4",
          type: "muse_clips",
          status: "queued",
        },
        locale: "vi",
      })
    )
    expect(htmlQueued).toContain("animate-spin")
    expect(htmlQueued).toContain("Đang xếp hàng chờ Muse tạo clip")
  })

  it("renders error message without spinner when job failed", () => {
    const htmlFailed = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "awaiting_review",
        latestJob: {
          id: "job-5",
          type: "muse_clips",
          status: "failed",
          error: "DELIVERY_NOT_CONFIRMED",
        },
        locale: "vi",
      })
    )
    // No spinner!
    expect(htmlFailed).not.toContain("animate-spin")
    // Shows failure title & error text
    expect(htmlFailed).toContain("Tạo clip Muse không thành công")
    expect(htmlFailed).toContain("Delivery not confirmed")
    expect(htmlFailed).toContain("Đi tới Cài đặt")
  })

  it("shows 'Thử lại kịch bản' when failed job is ai_script", () => {
    const html = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "failed",
        latestJob: {
          id: "job-ai-fail",
          type: "ai_script",
          status: "failed",
          error: "AI_HTTP_429",
        },
        locale: "vi",
      })
    )
    expect(html).toContain("Thử lại kịch bản")
    expect(html).not.toContain("Gửi lại Muse")
  })

  it("shows 'Gửi lại Muse' instead of 'Thử lại kịch bản' when muse_clips fails with retryable error", () => {
    const html = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "awaiting_review",
        latestJob: {
          id: "job-muse-fail",
          type: "muse_clips",
          status: "failed",
          error: "INTERNAL",
        },
        locale: "vi",
      })
    )
    expect(html).toContain("Gửi lại Muse")
    expect(html).not.toContain("Thử lại kịch bản")

    const htmlEn = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "awaiting_review",
        latestJob: {
          id: "job-muse-fail-en",
          type: "muse_clips",
          status: "failed",
          error: "NOT_SENT",
        },
        locale: "en",
      })
    )
    expect(htmlEn).toContain("Resend to Muse")
    expect(htmlEn).not.toContain("Retry script")
  })

  it("shows ONLY Settings link (no retry/resend button) when muse_clips fails with SESSION_EXPIRED or ALL_ACCOUNTS_FAILED", () => {
    for (const errCode of ["SESSION_EXPIRED", "ALL_ACCOUNTS_FAILED"]) {
      const html = renderToString(
        React.createElement(JobStatus, {
          videoId: "v1",
          videoStatus: "awaiting_review",
          latestJob: {
            id: `job-${errCode}`,
            type: "muse_clips",
            status: "failed",
            error: errCode,
          },
          locale: "vi",
        })
      )
      expect(html).toContain("Đi tới Cài đặt")
      expect(html).not.toContain("Gửi lại Muse")
      expect(html).not.toContain("Thử lại kịch bản")
    }
  })

  it("resendMuseForJob handles ok, BUSY, NOTHING_TO_DO, and NO_MUSE_ACCOUNT consistently with scene-editor", async () => {
    mocks.sendToMuse.mockResolvedValueOnce({ ok: true, jobId: "j-new" })
    expect(await resendMuseForJob("vid-1", "vi", mocks.sendToMuse)).toEqual({
      ok: true,
    })
    expect(mocks.sendToMuse).toHaveBeenCalledWith("vid-1")

    mocks.sendToMuse.mockResolvedValueOnce({ ok: false, code: "BUSY" })
    expect(await resendMuseForJob("vid-1", "vi", mocks.sendToMuse)).toEqual({
      ok: false,
      error: "Đang có tác vụ xử lý trên video này. Vui lòng chờ.",
    })

    mocks.sendToMuse.mockResolvedValueOnce({ ok: false, code: "NOTHING_TO_DO" })
    expect(await resendMuseForJob("vid-1", "en", mocks.sendToMuse)).toEqual({
      ok: false,
      error: "All scenes already have completed clips.",
    })
  })

  it("renders nothing for muse_demo_render job so demo errors are not mislabeled as script errors", () => {
    const htmlFailed = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "editing",
        latestJob: {
          id: "job-demo-fail",
          type: "muse_demo_render",
          status: "failed",
          error: "UNKNOWN_TYPE",
        },
        locale: "vi",
      })
    )
    expect(htmlFailed).toBe("")

    const htmlRunning = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "editing",
        latestJob: {
          id: "job-demo-running",
          type: "muse_demo_render",
          status: "running",
        },
        locale: "vi",
      })
    )
    expect(htmlRunning).toBe("")
  })

  it("labels unknown job types as neutral failure without retry button", () => {
    const html = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "failed",
        latestJob: {
          id: "job-custom-type",
          type: "custom_thirdparty_job",
          status: "failed",
          error: "NETWORK_TIMEOUT",
        },
        locale: "vi",
      })
    )
    expect(html).toContain("Tác vụ không thành công")
    expect(html).not.toContain("Tạo kịch bản không thành công")
    expect(html).not.toContain("Thử lại kịch bản")
  })

  it("renders 'Xem log' button and does not render the removed inline log list", () => {
    const html = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "generating_clips",
        latestJob: {
          id: "job-log-test",
          type: "muse_clips",
          status: "running",
          log: [
            { at: "2026-11-16T07:00:00Z", msg: "Tiến độ: 1/10, lỗi 0" },
          ],
        },
        locale: "vi",
      })
    )
    expect(html).toContain("Xem log")
    expect(html).not.toContain("Xem nhật ký tiến trình")
    expect(html).not.toContain("Ẩn nhật ký tiến trình")
  })

  it("renders progress text and bar for running muse_clips job in vi and en", () => {
    const htmlVi = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "generating_clips",
        latestJob: {
          id: "job-progress-vi",
          type: "muse_clips",
          status: "running",
          log: [
            { at: "2026-11-16T07:00:00Z", msg: "Tiến độ: 4/10, lỗi 1" },
          ],
        },
        locale: "vi",
      })
    )
    expect(htmlVi).toContain("Xong 4/10")
    expect(htmlVi).toContain("Lỗi")
    expect(htmlVi).toContain("text-destructive")
    expect(htmlVi).toContain('role="progressbar"')
    expect(htmlVi).toContain('aria-valuenow="40"')

    const htmlEn = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "generating_clips",
        latestJob: {
          id: "job-progress-en",
          type: "muse_clips",
          status: "running",
          log: [
            { at: "2026-11-16T07:00:00Z", msg: "Tiến độ: 4/10, lỗi 1" },
          ],
        },
        locale: "en",
      })
    )
    expect(htmlEn).toContain("Done 4/10")
    expect(htmlEn).toContain("Failed")
    expect(htmlEn).toContain("View log")
  })

  it("renders last progress values after run ends in failure", () => {
    const html = renderToString(
      React.createElement(JobStatus, {
        videoId: "v1",
        videoStatus: "awaiting_review",
        latestJob: {
          id: "job-failed-progress",
          type: "muse_clips",
          status: "failed",
          error: "INTERNAL",
          log: [
            { at: "2026-11-16T07:00:00Z", msg: "Tiến độ: 7/10, lỗi 2" },
            { at: "2026-11-16T07:01:00Z", msg: "Worker crashed" },
          ],
        },
        locale: "vi",
      })
    )
    expect(html).toContain("Xong 7/10")
    expect(html).toContain("Lỗi")
    expect(html).toContain("70%")
    expect(html).toContain("Tạo clip Muse không thành công")
    expect(html).toContain("Xem log")
  })
})
