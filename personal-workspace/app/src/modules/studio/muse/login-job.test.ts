import { beforeEach, describe, expect, it, vi } from "vitest"
import { museRotationOrder } from "@/modules/studio/muse-accounts"
import { runMuseCheckJob, runMuseLoginJob, type JobContext } from "./login-job"
import type { MuseBrowser } from "./types"

const mocks = vi.hoisted(() => ({
  acquireProfile: vi.fn(),
  acquireProfileWithBackoff: vi.fn(async (db, accountId, jobId) => mocks.acquireProfile(db, accountId, jobId)),
  releaseProfile: vi.fn(),
}))

vi.mock("./lock", () => ({
  acquireProfile: mocks.acquireProfile,
  acquireProfileWithBackoff: mocks.acquireProfileWithBackoff,
  releaseProfile: mocks.releaseProfile,
}))

describe("Muse Login & Check Jobs & Rotation Order", () => {
  describe("museRotationOrder", () => {
    it("moves selectedId to the front and sorts remaining accounts by position asc", () => {
      const accounts = [
        { id: "a", position: 0 },
        { id: "b", position: 1 },
        { id: "c", position: 2 },
      ]
      expect(museRotationOrder(accounts, "b")).toEqual(["b", "a", "c"])
      expect(museRotationOrder(accounts, "c")).toEqual(["c", "a", "b"])
    })

    it("returns all accounts by position asc when selectedId is null or not in list", () => {
      const accounts = [
        { id: "c", position: 2 },
        { id: "a", position: 0 },
        { id: "b", position: 1 },
      ]
      expect(museRotationOrder(accounts, null)).toEqual(["a", "b", "c"])
      expect(museRotationOrder(accounts, "non-existent")).toEqual(["a", "b", "c"])
    })

    it("handles empty accounts array", () => {
      expect(museRotationOrder([], "b")).toEqual([])
      expect(museRotationOrder([], null)).toEqual([])
    })
  })

  describe("runMuseLoginJob", () => {
    const mockDb = {
      studioMuseAccount: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      studioAiSettings: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    }

    const mockBrowser: MuseBrowser = {
      open: vi.fn(),
      login: vi.fn(),
      check: vi.fn(),
    }

    const createCtx = (
      accountId: string,
      userId = "user-1",
      executionToken = "token-login-1"
    ): JobContext => ({
      db: mockDb as unknown as import("@/generated/prisma/client").PrismaClient,
      job: {
        id: "job-1",
        userId,
        payload: { accountId },
        executionToken,
      },
      log: vi.fn().mockResolvedValue(undefined),
      cancelled: vi.fn().mockResolvedValue(false),
    })

    beforeEach(() => {
      vi.clearAllMocks()
    })

    it("throws NOT_FOUND if account does not belong to user", async () => {
      const ctx = createCtx("acc-1", "user-1")
      mockDb.studioMuseAccount.findFirst.mockResolvedValue(null)

      await expect(runMuseLoginJob(ctx, mockBrowser)).rejects.toMatchObject({
        code: "NOT_FOUND",
      })
      expect(mocks.acquireProfile).not.toHaveBeenCalled()
      expect(mockBrowser.login).not.toHaveBeenCalled()
    })

    it("throws PROFILE_BUSY and does not call login if acquireProfile fails", async () => {
      const ctx = createCtx("acc-1", "user-1")
      mockDb.studioMuseAccount.findFirst.mockResolvedValue({ id: "acc-1", userId: "user-1" })
      mocks.acquireProfile.mockResolvedValue(false)

      await expect(runMuseLoginJob(ctx, mockBrowser)).rejects.toMatchObject({
        code: "PROFILE_BUSY",
      })
      expect(mockBrowser.login).not.toHaveBeenCalled()
      expect(mocks.releaseProfile).not.toHaveBeenCalled()
    })

    it("logs message, logs in, checks session, updates account and releases profile on success", async () => {
      const ctx = createCtx("acc-1", "user-1")
      mockDb.studioMuseAccount.findFirst.mockResolvedValue({ id: "acc-1", userId: "user-1" })
      mocks.acquireProfile.mockResolvedValue(true)
      vi.mocked(mockBrowser.check).mockResolvedValue("expired")
      mockDb.studioMuseAccount.update.mockResolvedValue({ id: "acc-1" })

      const res = await runMuseLoginJob(ctx, mockBrowser)

      expect(res).toEqual({ sessionState: "expired" })
      expect(ctx.log).toHaveBeenCalledWith("Đang chờ đăng nhập trên máy chủ")
      expect(mockBrowser.login).toHaveBeenCalledWith(
        expect.stringContaining("acc-1"),
        expect.objectContaining({ maxMs: 600_000 })
      )
      expect(mockBrowser.check).toHaveBeenCalled()
      expect(mockDb.studioMuseAccount.update).toHaveBeenCalledWith({
        where: { id: "acc-1" },
        data: {
          sessionState: "expired",
          checkedAt: expect.any(Date),
        },
      })
      expect(mocks.releaseProfile).toHaveBeenCalledWith(
        mockDb,
        "acc-1",
        "job-1",
        "token-login-1"
      )
    })

    it("releases profile even when login throws error", async () => {
      const ctx = createCtx("acc-1", "user-1")
      mockDb.studioMuseAccount.findFirst.mockResolvedValue({ id: "acc-1", userId: "user-1" })
      mocks.acquireProfile.mockResolvedValue(true)
      vi.mocked(mockBrowser.login).mockRejectedValue(new Error("Login failed"))

      await expect(runMuseLoginJob(ctx, mockBrowser)).rejects.toThrow("Login failed")
      expect(mocks.releaseProfile).toHaveBeenCalledWith(
        mockDb,
        "acc-1",
        "job-1",
        "token-login-1"
      )
    })

    it("passes shouldStop to browser.login, skips check/update, and releases profile when cancelled during login", async () => {
      let isCancelled = false
      const ctx: JobContext = {
        db: mockDb as unknown as import("@/generated/prisma/client").PrismaClient,
        job: {
          id: "job-cancel-1",
          userId: "user-1",
          payload: { accountId: "acc-1" },
          executionToken: "token-cancel-1",
        },
        log: vi.fn().mockResolvedValue(undefined),
        cancelled: vi.fn(async () => isCancelled),
      }
      mockDb.studioMuseAccount.findFirst.mockResolvedValue({
        id: "acc-1",
        userId: "user-1",
        sessionState: "expired",
      })
      mocks.acquireProfile.mockResolvedValue(true)

      vi.mocked(mockBrowser.login).mockImplementation(async (_dir, opts) => {
        expect(opts.maxMs).toBe(600_000)
        expect(typeof opts.shouldStop).toBe("function")
        expect(await opts.shouldStop?.()).toBe(false)
        isCancelled = true
        expect(await opts.shouldStop?.()).toBe(true)
      })

      const res = await runMuseLoginJob(ctx, mockBrowser)

      expect(res).toMatchObject({ cancelled: true })
      expect(mockBrowser.check).not.toHaveBeenCalled()
      expect(mockDb.studioMuseAccount.update).not.toHaveBeenCalled()
      expect(mocks.releaseProfile).toHaveBeenCalledWith(
        mockDb,
        "acc-1",
        "job-cancel-1",
        "token-cancel-1"
      )
    })
  })

  describe("runMuseCheckJob", () => {
    const mockDb = {
      studioMuseAccount: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      studioAiSettings: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    }

    const mockBrowser: MuseBrowser = {
      open: vi.fn(),
      login: vi.fn(),
      check: vi.fn(),
    }

    const createCtx = (
      accountId: string,
      userId = "user-1",
      executionToken = "token-check-1"
    ): JobContext => ({
      db: mockDb as unknown as import("@/generated/prisma/client").PrismaClient,
      job: {
        id: "job-check-1",
        userId,
        payload: { accountId },
        executionToken,
      },
      log: vi.fn().mockResolvedValue(undefined),
      cancelled: vi.fn().mockResolvedValue(false),
    })

    beforeEach(() => {
      vi.clearAllMocks()
    })

    it("throws NOT_FOUND if account does not belong to user", async () => {
      const ctx = createCtx("acc-1", "user-1")
      mockDb.studioMuseAccount.findFirst.mockResolvedValue(null)

      await expect(runMuseCheckJob(ctx, mockBrowser)).rejects.toMatchObject({
        code: "NOT_FOUND",
      })
      expect(mocks.acquireProfile).not.toHaveBeenCalled()
      expect(mockBrowser.check).not.toHaveBeenCalled()
    })

    it("throws PROFILE_BUSY if acquireProfile fails and does not call check", async () => {
      const ctx = createCtx("acc-1", "user-1")
      mockDb.studioMuseAccount.findFirst.mockResolvedValue({ id: "acc-1", userId: "user-1" })
      mocks.acquireProfile.mockResolvedValue(false)

      await expect(runMuseCheckJob(ctx, mockBrowser)).rejects.toMatchObject({
        code: "PROFILE_BUSY",
      })
      expect(mockBrowser.check).not.toHaveBeenCalled()
      expect(mocks.releaseProfile).not.toHaveBeenCalled()
    })

    it("checks session, updates account and releases profile on success", async () => {
      const ctx = createCtx("acc-1", "user-1")
      mockDb.studioMuseAccount.findFirst.mockResolvedValue({ id: "acc-1", userId: "user-1" })
      mocks.acquireProfile.mockResolvedValue(true)
      vi.mocked(mockBrowser.check).mockResolvedValue("ok")
      mockDb.studioMuseAccount.update.mockResolvedValue({ id: "acc-1" })

      const res = await runMuseCheckJob(ctx, mockBrowser)

      expect(res).toEqual({ sessionState: "ok" })
      expect(mockBrowser.login).not.toHaveBeenCalled()
      expect(mockBrowser.check).toHaveBeenCalledWith(
        expect.stringContaining("acc-1"),
        { hidden: true }
      )
      expect(mockDb.studioMuseAccount.update).toHaveBeenCalledWith({
        where: { id: "acc-1" },
        data: {
          sessionState: "ok",
          checkedAt: expect.any(Date),
        },
      })
      expect(mocks.releaseProfile).toHaveBeenCalledWith(
        mockDb,
        "acc-1",
        "job-check-1",
        "token-check-1"
      )
    })

    it("passes hidden: false to browser.check when museBrowserHidden is false", async () => {
      const ctx = createCtx("acc-1", "user-1")
      mockDb.studioMuseAccount.findFirst.mockResolvedValue({ id: "acc-1", userId: "user-1" })
      mockDb.studioAiSettings.findUnique.mockResolvedValueOnce({
        museBrowserHidden: false,
      })
      mocks.acquireProfile.mockResolvedValue(true)
      vi.mocked(mockBrowser.check).mockResolvedValue("ok")
      mockDb.studioMuseAccount.update.mockResolvedValue({ id: "acc-1" })

      const res = await runMuseCheckJob(ctx, mockBrowser)

      expect(res).toEqual({ sessionState: "ok" })
      expect(mockBrowser.check).toHaveBeenCalledWith(
        expect.stringContaining("acc-1"),
        { hidden: false }
      )
    })

    it("releases profile even when check throws error", async () => {
      const ctx = createCtx("acc-1", "user-1")
      mockDb.studioMuseAccount.findFirst.mockResolvedValue({ id: "acc-1", userId: "user-1" })
      mocks.acquireProfile.mockResolvedValue(true)
      vi.mocked(mockBrowser.check).mockRejectedValue(new Error("Check error"))

      await expect(runMuseCheckJob(ctx, mockBrowser)).rejects.toThrow("Check error")
      expect(mocks.releaseProfile).toHaveBeenCalledWith(
        mockDb,
        "acc-1",
        "job-check-1",
        "token-check-1"
      )
    })
  })
})
