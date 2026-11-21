import { describe, expect, it } from "vitest"
import {
  ALL_WORKERS_ID,
  COMPOSE_PROFILES,
  LOG_LINE_OPTIONS,
  OPS_AGENT_ID,
  SERVICES,
  getService,
  isActionAllowed,
  isValidLines,
} from "./registry"

describe("runtime-ops registry", () => {
  it("has unique service ids across all registered services", () => {
    const ids = SERVICES.map((s) => s.id)
    const uniqueIds = new Set(ids)
    expect(uniqueIds.size).toBe(ids.length)
  })

  it("defines standard compose profiles and log line options", () => {
    expect(COMPOSE_PROFILES).toEqual(["muse", "crawl", "tts", "prod"])
    expect(LOG_LINE_OPTIONS).toEqual([200, 500, 1000])
  })

  it("retrieves services by id correctly", () => {
    expect(getService("db")?.id).toBe("db")
    expect(getService("web")?.kind).toBe("docker")
    expect(getService("ai-office")?.kind).toBe("systemd")
    expect(getService("non-existent-service")).toBeUndefined()
  })

  describe("isActionAllowed", () => {
    it("allows restart for ALL_WORKERS_ID, but disallows other actions", () => {
      expect(isActionAllowed(ALL_WORKERS_ID, "restart")).toBe(true)
      expect(isActionAllowed(ALL_WORKERS_ID, "stop")).toBe(false)
      expect(isActionAllowed(ALL_WORKERS_ID, "start")).toBe(false)
      expect(isActionAllowed(ALL_WORKERS_ID, "logs")).toBe(false)
    })

    it("disallows all actions for OPS_AGENT_ID", () => {
      expect(isActionAllowed(OPS_AGENT_ID, "restart")).toBe(false)
      expect(isActionAllowed(OPS_AGENT_ID, "stop")).toBe(false)
      expect(isActionAllowed(OPS_AGENT_ID, "start")).toBe(false)
      expect(isActionAllowed(OPS_AGENT_ID, "logs")).toBe(false)
    })

    it("disallows actions on unknown services", () => {
      expect(isActionAllowed("unknown-service", "restart")).toBe(false)
      expect(isActionAllowed("unknown-service", "logs")).toBe(false)
    })

    it("respects service-specific allowed actions", () => {
      // db only allows logs
      expect(isActionAllowed("db", "logs")).toBe(true)
      expect(isActionAllowed("db", "restart")).toBe(false)
      expect(isActionAllowed("db", "stop")).toBe(false)

      // web allows restart and logs, but not stop or start
      expect(isActionAllowed("web", "restart")).toBe(true)
      expect(isActionAllowed("web", "logs")).toBe(true)
      expect(isActionAllowed("web", "stop")).toBe(false)
      expect(isActionAllowed("web", "start")).toBe(false)

      // web-prod allows stop, start, logs, but not restart
      expect(isActionAllowed("web-prod", "stop")).toBe(true)
      expect(isActionAllowed("web-prod", "start")).toBe(true)
      expect(isActionAllowed("web-prod", "logs")).toBe(true)
      expect(isActionAllowed("web-prod", "restart")).toBe(false)

      // worker-studio-ai allows restart, stop, start, logs
      expect(isActionAllowed("worker-studio-ai", "restart")).toBe(true)
      expect(isActionAllowed("worker-studio-ai", "stop")).toBe(true)
      expect(isActionAllowed("worker-studio-ai", "start")).toBe(true)
      expect(isActionAllowed("worker-studio-ai", "logs")).toBe(true)

      // ai-office allows restart, stop, start, logs
      expect(isActionAllowed("ai-office", "restart")).toBe(true)
      expect(isActionAllowed("ai-office", "stop")).toBe(true)
      expect(isActionAllowed("ai-office", "start")).toBe(true)
      expect(isActionAllowed("ai-office", "logs")).toBe(true)
    })
  })

  describe("isValidLines", () => {
    it("returns true only for valid line options", () => {
      expect(isValidLines(200)).toBe(true)
      expect(isValidLines(500)).toBe(true)
      expect(isValidLines(1000)).toBe(true)

      expect(isValidLines(0)).toBe(false)
      expect(isValidLines(100)).toBe(false)
      expect(isValidLines(300)).toBe(false)
      expect(isValidLines(2000)).toBe(false)
      expect(isValidLines("200")).toBe(false)
      expect(isValidLines(null)).toBe(false)
      expect(isValidLines(undefined)).toBe(false)
      expect(isValidLines({})).toBe(false)
    })
  })
})
