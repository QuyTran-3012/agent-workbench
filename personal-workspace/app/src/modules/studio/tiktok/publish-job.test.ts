import { describe, expect, it, vi } from "vitest"

const upload = vi.fn()
vi.mock("@/modules/studio/tiktok/publish-script", () => ({
  runTikTokUploadAndCopyrightCheck: upload,
  TikTokPublishScriptError: class extends Error {},
}))
vi.mock("@/modules/studio/storage", () => ({ tiktokProfileDir: () => "profile" }))

const { runTikTokPublishJob } = await import("./publish-job")

function ctx(claimCount: number) {
  const updateMany = vi.fn().mockResolvedValue({ count: claimCount })
  const db = {
    studioTikTokPublish: {
      findFirst: vi.fn().mockResolvedValue({
        id: "p1",
        captionSnapshot: "c",
        account: { id: "a1", sessionState: "ok" },
        demoRender: { filePath: "demo.mp4", status: "completed" },
      }),
      updateMany,
      update: vi.fn(),
    },
  }
  return {
    updateMany,
    run: () =>
      runTikTokPublishJob({
        db: db as never,
        job: { id: "j1", userId: "u1", payload: { publishId: "p1", mode: "post" } } as never,
        log: async () => {},
        cancelled: async () => false,
      }),
  }
}

describe("runTikTokPublishJob", () => {
  it("does not open the browser when the row was already claimed (requeue or duplicate job)", async () => {
    upload.mockReset()
    const c = ctx(0)
    expect(await c.run()).toEqual({ skipped: true, publishId: "p1" })
    expect(upload).not.toHaveBeenCalled()
    expect(c.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "p1", status: { in: ["draft", "queued"] } }),
    }))
  })

  it("uploads once it wins the claim", async () => {
    upload.mockReset().mockResolvedValue({ action: "posted" })
    expect(await ctx(1).run()).toMatchObject({ status: "posted" })
    expect(upload).toHaveBeenCalledTimes(1)
  })
})
