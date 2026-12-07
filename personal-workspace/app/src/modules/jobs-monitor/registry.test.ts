import { describe, expect, it } from "vitest"
import { SERVICES } from "@/modules/runtime-ops/registry"
import {
  compareRows,
  decodeCursor,
  encodeCursor,
  isTerminal,
  jobTitle,
  normalizeBossState,
  normalizeStatus,
  QUEUE_SERVICE,
  sortTimeOf,
  sourceOfStudioType,
  STALE_HEARTBEAT_MS,
  STALE_OVERRIDES_MS,
  staleThresholdMs,
  viewOf,
} from "./registry"
import type { JobCursor, JobRow, JobSource } from "./types"

describe("jobs-monitor registry", () => {
  describe("QUEUE_SERVICE", () => {
    it("maps every queue/lane to a service id that exists in the runtime-ops registry", () => {
      const knownServiceIds = new Set(SERVICES.map((s) => s.id))
      for (const [queueOrLane, serviceId] of Object.entries(QUEUE_SERVICE)) {
        expect(
          knownServiceIds.has(serviceId),
          `Service id "${serviceId}" for "${queueOrLane}" not found in runtime-ops SERVICES`,
        ).toBe(true)
      }
    })
  })

  describe("stale thresholds", () => {
    it("uses default STALE_HEARTBEAT_MS (180_000) for standard jobs", () => {
      expect(STALE_HEARTBEAT_MS).toBe(180_000)
      expect(staleThresholdMs("ai_check")).toBe(180_000)
      expect(staleThresholdMs("crawl_mode")).toBe(180_000)
      expect(staleThresholdMs("unknown_type")).toBe(180_000)
    })

    it("uses STALE_OVERRIDES_MS (660_000) for muse_login and tiktok_login", () => {
      expect(STALE_OVERRIDES_MS.muse_login).toBe(660_000)
      expect(STALE_OVERRIDES_MS.tiktok_login).toBe(660_000)
      expect(staleThresholdMs("muse_login")).toBe(660_000)
      expect(staleThresholdMs("tiktok_login")).toBe(660_000)
    })
  })

  describe("sourceOfStudioType", () => {
    it("identifies muse prefix", () => {
      expect(sourceOfStudioType("muse_login")).toBe("muse")
      expect(sourceOfStudioType("muse_clips")).toBe("muse")
      expect(sourceOfStudioType("muse_check")).toBe("muse")
    })

    it("identifies tiktok prefix", () => {
      expect(sourceOfStudioType("tiktok_login")).toBe("tiktok")
      expect(sourceOfStudioType("tiktok_publish")).toBe("tiktok")
      expect(sourceOfStudioType("tiktok_check")).toBe("tiktok")
    })

    it("falls back to studio for any other type", () => {
      expect(sourceOfStudioType("ai_check")).toBe("studio")
      expect(sourceOfStudioType("philo_script")).toBe("studio")
      expect(sourceOfStudioType("other_task")).toBe("studio")
    })
  })

  describe("normalizeStatus", () => {
    it("normalizes studio / muse / tiktok statuses", () => {
      const sources: JobSource[] = ["studio", "muse", "tiktok"]
      for (const source of sources) {
        expect(normalizeStatus(source, "queued")).toBe("queued")
        expect(normalizeStatus(source, "running")).toBe("running")
        expect(normalizeStatus(source, "succeeded")).toBe("succeeded")
        expect(normalizeStatus(source, "failed")).toBe("failed")
        expect(normalizeStatus(source, "cancelled")).toBe("cancelled")
        expect(normalizeStatus(source, "partial")).toBe("unknown")
        expect(normalizeStatus(source, "unexpected_status")).toBe("unknown")
      }
    })

    it("normalizes crawl statuses including partial", () => {
      expect(normalizeStatus("crawl", "queued")).toBe("queued")
      expect(normalizeStatus("crawl", "running")).toBe("running")
      expect(normalizeStatus("crawl", "succeeded")).toBe("succeeded")
      expect(normalizeStatus("crawl", "partial")).toBe("partial")
      expect(normalizeStatus("crawl", "failed")).toBe("failed")
      expect(normalizeStatus("crawl", "cancelled")).toBe("cancelled")
      expect(normalizeStatus("crawl", "unknown_raw")).toBe("unknown")
    })

    it("normalizes ai-office statuses", () => {
      expect(normalizeStatus("ai-office", "running")).toBe("running")
      expect(normalizeStatus("ai-office", "succeeded")).toBe("succeeded")
      expect(normalizeStatus("ai-office", "failed")).toBe("failed")
      expect(normalizeStatus("ai-office", "cancelled")).toBe("cancelled")
      expect(normalizeStatus("ai-office", "queued")).toBe("unknown")
      expect(normalizeStatus("ai-office", "partial")).toBe("unknown")
      expect(normalizeStatus("ai-office", "unknown_raw")).toBe("unknown")
    })

    it("handles unknown source gracefully without throwing", () => {
      expect(normalizeStatus("something_else" as unknown as JobSource, "running")).toBe("unknown")
    })
  })

  describe("normalizeBossState", () => {
    it("maps pg-boss states to canonical JobStatus", () => {
      expect(normalizeBossState("created")).toBe("queued")
      expect(normalizeBossState("retry")).toBe("queued")
      expect(normalizeBossState("active")).toBe("running")
      expect(normalizeBossState("completed")).toBe("succeeded")
      expect(normalizeBossState("failed")).toBe("failed")
      expect(normalizeBossState("cancelled")).toBe("cancelled")
      expect(normalizeBossState("expired")).toBe("unknown")
      expect(normalizeBossState("other")).toBe("unknown")
    })
  })

  describe("isTerminal", () => {
    it("identifies terminal statuses", () => {
      expect(isTerminal("succeeded")).toBe(true)
      expect(isTerminal("partial")).toBe(true)
      expect(isTerminal("failed")).toBe(true)
      expect(isTerminal("cancelled")).toBe(true)
    })

    it("identifies non-terminal statuses", () => {
      expect(isTerminal("queued")).toBe(false)
      expect(isTerminal("running")).toBe(false)
      expect(isTerminal("unknown")).toBe(false)
    })
  })

  describe("viewOf", () => {
    it("assigns non-stale rows to their primary view", () => {
      expect(viewOf({ status: "running", stale: null })).toEqual(["running"])
      expect(viewOf({ status: "unknown", stale: null })).toEqual(["running"])
      expect(viewOf({ status: "queued", stale: null })).toEqual(["queue"])
      expect(viewOf({ status: "succeeded", stale: null })).toEqual(["history"])
      expect(viewOf({ status: "failed", stale: null })).toEqual(["history"])
      expect(viewOf({ status: "partial", stale: null })).toEqual(["history"])
      expect(viewOf({ status: "cancelled", stale: null })).toEqual(["history"])
    })

    it("includes stale rows in running view even when terminal or queued", () => {
      expect(viewOf({ status: "failed", stale: "heartbeat" })).toEqual([
        "running",
        "history",
      ])
      expect(viewOf({ status: "succeeded", stale: "queue-mismatch" })).toEqual([
        "running",
        "history",
      ])
      expect(viewOf({ status: "queued", stale: "queue-mismatch" })).toEqual([
        "running",
        "queue",
      ])
    })
  })

  describe("sortTimeOf", () => {
    const row = {
      createdAt: "2026-11-22T08:00:00.000Z",
      startedAt: "2026-11-22T08:05:00.000Z",
      finishedAt: "2026-11-22T08:15:00.000Z",
    }

    it("returns startedAt ?? createdAt for running view", () => {
      expect(sortTimeOf(row, "running")).toBe("2026-11-22T08:05:00.000Z")
      expect(sortTimeOf({ ...row, startedAt: null }, "running")).toBe("2026-11-22T08:00:00.000Z")
    })

    it("returns createdAt for queue view", () => {
      expect(sortTimeOf(row, "queue")).toBe("2026-11-22T08:00:00.000Z")
    })

    it("returns finishedAt ?? createdAt for history view", () => {
      expect(sortTimeOf(row, "history")).toBe("2026-11-22T08:15:00.000Z")
      expect(sortTimeOf({ ...row, finishedAt: null }, "history")).toBe("2026-11-22T08:00:00.000Z")
    })
  })

  describe("compareRows", () => {
    it("sorts descending by sortTimeOf", () => {
      const earlier: Pick<JobRow, "id" | "createdAt" | "startedAt" | "finishedAt"> = {
        id: "job-1",
        createdAt: "2026-11-22T08:00:00.000Z",
        startedAt: null,
        finishedAt: null,
      }
      const later: Pick<JobRow, "id" | "createdAt" | "startedAt" | "finishedAt"> = {
        id: "job-2",
        createdAt: "2026-11-22T09:00:00.000Z",
        startedAt: null,
        finishedAt: null,
      }

      // later comes before earlier in descending order -> compareRows(later, earlier) < 0
      expect(compareRows(later, earlier, "queue")).toBeLessThan(0)
      expect(compareRows(earlier, later, "queue")).toBeGreaterThan(0)
    })

    it("sorts descending by id when times are equal", () => {
      const rowA: Pick<JobRow, "id" | "createdAt" | "startedAt" | "finishedAt"> = {
        id: "job-a",
        createdAt: "2026-11-22T08:00:00.000Z",
        startedAt: null,
        finishedAt: null,
      }
      const rowB: Pick<JobRow, "id" | "createdAt" | "startedAt" | "finishedAt"> = {
        id: "job-b",
        createdAt: "2026-11-22T08:00:00.000Z",
        startedAt: null,
        finishedAt: null,
      }

      // "job-b" > "job-a", so job-b comes first in descending order -> compareRows(rowB, rowA) < 0
      expect(compareRows(rowB, rowA, "queue")).toBeLessThan(0)
      expect(compareRows(rowA, rowB, "queue")).toBeGreaterThan(0)
      expect(compareRows(rowA, rowA, "queue")).toBe(0)
    })
  })

  describe("encodeCursor and decodeCursor", () => {
    it("round-trips a valid cursor", () => {
      const cursor: JobCursor = {
        t: "2026-11-22T10:00:00.000Z",
        id: "job-123",
      }
      const encoded = encodeCursor(cursor)
      expect(typeof encoded).toBe("string")
      expect(encoded.length).toBeGreaterThan(0)
      const decoded = decodeCursor(encoded)
      expect(decoded).toEqual(cursor)
    })

    it("returns null for missing, malformed, or wrong-shaped input without throwing", () => {
      expect(decodeCursor(null)).toBeNull()
      expect(decodeCursor(undefined)).toBeNull()
      expect(decodeCursor("")).toBeNull()
      expect(decodeCursor("   ")).toBeNull()
      expect(decodeCursor("not-base64!@#$%^")).toBeNull()

      // Valid base64, invalid JSON
      const invalidJson = Buffer.from("not-json").toString("base64url")
      expect(decodeCursor(invalidJson)).toBeNull()

      // Valid JSON primitive or array
      const jsonNumber = Buffer.from("123").toString("base64url")
      expect(decodeCursor(jsonNumber)).toBeNull()
      const jsonArray = Buffer.from("[1,2,3]").toString("base64url")
      expect(decodeCursor(jsonArray)).toBeNull()

      // Object missing t or id
      const missingId = Buffer.from(JSON.stringify({ t: "2026-11-22T00:00:00.000Z" })).toString("base64url")
      expect(decodeCursor(missingId)).toBeNull()
      const missingT = Buffer.from(JSON.stringify({ id: "job-1" })).toString("base64url")
      expect(decodeCursor(missingT)).toBeNull()
      const emptyT = Buffer.from(JSON.stringify({ t: " ", id: "job-1" })).toString("base64url")
      expect(decodeCursor(emptyT)).toBeNull()
      const emptyId = Buffer.from(JSON.stringify({ t: "2026-11-22", id: " " })).toString("base64url")
      expect(decodeCursor(emptyId)).toBeNull()
    })
  })

  describe("jobTitle", () => {
    it("maps known studio types to readable English labels", () => {
      const expected: Record<string, string> = {
        ai_check: "AI key check",
        ai_script: "AI script",
        muse_check: "Muse session check",
        muse_login: "Muse login",
        muse_clips: "Muse clips",
        muse_demo_render: "Muse demo render",
        philo_image: "Philosophy image",
        philo_script: "Philosophy script",
        philo_tts: "Philosophy voice",
        tiktok_check: "TikTok session check",
        tiktok_login: "TikTok login",
        tiktok_publish: "TikTok publish",
      }

      for (const [type, title] of Object.entries(expected)) {
        expect(jobTitle("studio", type)).toBe(title)
        expect(jobTitle("muse", type)).toBe(title)
        expect(jobTitle("tiktok", type)).toBe(title)
      }
    })

    it("returns raw type for unknown studio types", () => {
      expect(jobTitle("studio", "custom_job")).toBe("custom_job")
    })

    it("formats crawl jobs as Crawl: <mode>", () => {
      expect(jobTitle("crawl", "batch")).toBe("Crawl: batch")
      expect(jobTitle("crawl", "single")).toBe("Crawl: single")
    })

    it("capitalises stage for ai-office", () => {
      expect(jobTitle("ai-office", "planning")).toBe("Planning")
      expect(jobTitle("ai-office", "architecture")).toBe("Architecture")
      expect(jobTitle("ai-office", "requirements")).toBe("Requirements")
      expect(jobTitle("ai-office", "")).toBe("")
    })
  })
})
