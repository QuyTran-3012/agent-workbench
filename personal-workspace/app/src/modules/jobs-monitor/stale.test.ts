import { describe, expect, it } from "vitest"
import { detectStale } from "./stale"

describe("detectStale", () => {
  const now = new Date("2026-11-22T12:00:00.000Z")

  describe("queue-mismatch", () => {
    it("detects mismatch when job is terminal but boss is queued (created)", () => {
      const result = detectStale(
        {
          status: "failed",
          type: "ai_script",
          heartbeatAt: null,
          startedAt: null,
          bossState: "created",
        },
        now,
      )
      expect(result).toBe("queue-mismatch")
    })

    it("detects mismatch when job is terminal but boss is queued (retry)", () => {
      const result = detectStale(
        {
          status: "cancelled",
          type: "ai_script",
          heartbeatAt: null,
          startedAt: null,
          bossState: "retry",
        },
        now,
      )
      expect(result).toBe("queue-mismatch")
    })

    it("detects mismatch when job is terminal but boss is running (active)", () => {
      const result = detectStale(
        {
          status: "succeeded",
          type: "ai_script",
          heartbeatAt: null,
          startedAt: null,
          bossState: "active",
        },
        now,
      )
      expect(result).toBe("queue-mismatch")
    })

    it("detects mismatch when job is running but boss is completed", () => {
      const result = detectStale(
        {
          status: "running",
          type: "ai_script",
          heartbeatAt: new Date(now.getTime() - 10_000).toISOString(),
          startedAt: new Date(now.getTime() - 20_000).toISOString(),
          bossState: "completed",
        },
        now,
      )
      expect(result).toBe("queue-mismatch")
    })

    it("detects mismatch when job is running but boss is failed", () => {
      const result = detectStale(
        {
          status: "running",
          type: "ai_script",
          heartbeatAt: new Date(now.getTime() - 10_000).toISOString(),
          startedAt: new Date(now.getTime() - 20_000).toISOString(),
          bossState: "failed",
        },
        now,
      )
      expect(result).toBe("queue-mismatch")
    })

    it("detects mismatch when job is running but boss is cancelled", () => {
      const result = detectStale(
        {
          status: "running",
          type: "ai_script",
          heartbeatAt: new Date(now.getTime() - 10_000).toISOString(),
          startedAt: new Date(now.getTime() - 20_000).toISOString(),
          bossState: "cancelled",
        },
        now,
      )
      expect(result).toBe("queue-mismatch")
    })

    it("returns null when boss queued and job queued", () => {
      expect(
        detectStale(
          {
            status: "queued",
            type: "ai_script",
            heartbeatAt: null,
            startedAt: null,
            bossState: "created",
          },
          now,
        ),
      ).toBeNull()

      expect(
        detectStale(
          {
            status: "queued",
            type: "ai_script",
            heartbeatAt: null,
            startedAt: null,
            bossState: "retry",
          },
          now,
        ),
      ).toBeNull()
    })

    it("returns null when boss running and job running with fresh heartbeat", () => {
      expect(
        detectStale(
          {
            status: "running",
            type: "ai_script",
            heartbeatAt: new Date(now.getTime() - 5_000).toISOString(),
            startedAt: new Date(now.getTime() - 10_000).toISOString(),
            bossState: "active",
          },
          now,
        ),
      ).toBeNull()
    })

    it("queue-mismatch takes precedence over heartbeat stale", () => {
      // Both queue mismatch (boss is completed) and heartbeat expired (300s > 180s)
      const result = detectStale(
        {
          status: "running",
          type: "ai_script",
          heartbeatAt: new Date(now.getTime() - 300_000).toISOString(),
          startedAt: new Date(now.getTime() - 400_000).toISOString(),
          bossState: "completed",
        },
        now,
      )
      expect(result).toBe("queue-mismatch")
    })

    it("ignores unknown bossState and falls through", () => {
      const result = detectStale(
        {
          status: "running",
          type: "ai_script",
          heartbeatAt: new Date(now.getTime() - 10_000).toISOString(),
          startedAt: new Date(now.getTime() - 20_000).toISOString(),
          bossState: "some-unknown-state",
        },
        now,
      )
      expect(result).toBeNull()
    })
  })

  describe("heartbeat", () => {
    it("flags running job as heartbeat stale if neither heartbeatAt nor startedAt exists", () => {
      const result = detectStale(
        {
          status: "running",
          type: "ai_script",
          heartbeatAt: null,
          startedAt: null,
          bossState: null,
        },
        now,
      )
      expect(result).toBe("heartbeat")
    })

    it("flags running job as heartbeat stale when heartbeatAt is older than default 180s", () => {
      const result = detectStale(
        {
          status: "running",
          type: "ai_script",
          heartbeatAt: new Date(now.getTime() - 180_001).toISOString(),
          startedAt: new Date(now.getTime() - 300_000).toISOString(),
          bossState: null,
        },
        now,
      )
      expect(result).toBe("heartbeat")
    })

    it("flags running job as heartbeat stale when heartbeatAt is null and startedAt is older than 180s", () => {
      const result = detectStale(
        {
          status: "running",
          type: "ai_script",
          heartbeatAt: null,
          startedAt: new Date(now.getTime() - 180_001).toISOString(),
          bossState: null,
        },
        now,
      )
      expect(result).toBe("heartbeat")
    })

    it("returns null when heartbeatAt is within threshold (180s)", () => {
      const result = detectStale(
        {
          status: "running",
          type: "ai_script",
          heartbeatAt: new Date(now.getTime() - 179_000).toISOString(),
          startedAt: new Date(now.getTime() - 500_000).toISOString(),
          bossState: null,
        },
        now,
      )
      expect(result).toBeNull()
    })

    it("honours overrides for muse_login (660s threshold)", () => {
      // 300s is > 180s default, but <= 660s for muse_login
      const freshResult = detectStale(
        {
          status: "running",
          type: "muse_login",
          heartbeatAt: new Date(now.getTime() - 300_000).toISOString(),
          startedAt: new Date(now.getTime() - 400_000).toISOString(),
          bossState: null,
        },
        now,
      )
      expect(freshResult).toBeNull()

      // 661s is > 660s threshold
      const staleResult = detectStale(
        {
          status: "running",
          type: "muse_login",
          heartbeatAt: new Date(now.getTime() - 661_000).toISOString(),
          startedAt: new Date(now.getTime() - 700_000).toISOString(),
          bossState: null,
        },
        now,
      )
      expect(staleResult).toBe("heartbeat")
    })

    it("honours overrides for tiktok_login (660s threshold)", () => {
      const freshResult = detectStale(
        {
          status: "running",
          type: "tiktok_login",
          heartbeatAt: new Date(now.getTime() - 500_000).toISOString(),
          startedAt: new Date(now.getTime() - 600_000).toISOString(),
          bossState: null,
        },
        now,
      )
      expect(freshResult).toBeNull()

      const staleResult = detectStale(
        {
          status: "running",
          type: "tiktok_login",
          heartbeatAt: new Date(now.getTime() - 661_000).toISOString(),
          startedAt: new Date(now.getTime() - 700_000).toISOString(),
          bossState: null,
        },
        now,
      )
      expect(staleResult).toBe("heartbeat")
    })

    it("flags invalid timestamp string as heartbeat stale when running", () => {
      const result = detectStale(
        {
          status: "running",
          type: "ai_script",
          heartbeatAt: "not-a-valid-date",
          startedAt: null,
          bossState: null,
        },
        now,
      )
      expect(result).toBe("heartbeat")
    })

    it("does not flag non-running jobs as heartbeat stale even with old timestamps", () => {
      const oldTime = new Date(now.getTime() - 1_000_000).toISOString()
      for (const st of ["queued", "succeeded", "failed", "cancelled", "unknown"] as const) {
        expect(
          detectStale(
            {
              status: st,
              type: "ai_script",
              heartbeatAt: oldTime,
              startedAt: oldTime,
              bossState: null,
            },
            now,
          ),
        ).toBeNull()
      }
    })
  })
})
