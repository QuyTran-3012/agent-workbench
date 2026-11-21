import { describe, expect, it } from "vitest"
import {
  type StatusRow,
  buildStatusRows,
  parseDockerInspect,
  parseSystemdShow,
} from "./status"

describe("runtime-ops status", () => {
  const now = new Date("2026-11-21T12:00:00Z")

  describe("parseDockerInspect", () => {
    it("parses running container with health checks", () => {
      const inspectData = [
        {
          Config: {
            Labels: { "com.docker.compose.service": "db" },
          },
          State: {
            Status: "running",
            Health: { Status: "healthy" },
            StartedAt: "2026-11-21T08:00:00Z",
            ExitCode: 0,
          },
          RestartCount: 2,
        },
        {
          Config: {
            Labels: { "com.docker.compose.service": "web" },
          },
          State: {
            Status: "running",
            Health: { Status: "starting" },
            StartedAt: "2026-11-21T08:05:00Z",
            ExitCode: 0,
          },
          RestartCount: 0,
        },
        {
          Config: {
            Labels: { "com.docker.compose.service": "cit-voice" },
          },
          State: {
            Status: "running",
            Health: { Status: "unhealthy" },
            StartedAt: "2026-11-21T08:10:00Z",
            ExitCode: 0,
          },
          RestartCount: 1,
        },
      ]

      const map = parseDockerInspect(JSON.stringify(inspectData), now)
      expect(map.get("db")).toEqual({
        state: "running",
        detail: null,
        startedAt: new Date("2026-11-21T08:00:00Z"),
        restartCount: 2,
        exitCode: 0,
      })
      expect(map.get("web")).toEqual({
        state: "starting",
        detail: null,
        startedAt: new Date("2026-11-21T08:05:00Z"),
        restartCount: 0,
        exitCode: 0,
      })
      expect(map.get("cit-voice")).toEqual({
        state: "unhealthy",
        detail: null,
        startedAt: new Date("2026-11-21T08:10:00Z"),
        restartCount: 1,
        exitCode: 0,
      })
    })

    it("parses restarting status as failed with detail", () => {
      const inspectData = [
        {
          Config: {
            Labels: { "com.docker.compose.service": "worker-studio-ai" },
          },
          State: {
            Status: "restarting",
            StartedAt: "2026-11-21T08:00:00Z",
            ExitCode: 1,
          },
          RestartCount: 5,
        },
      ]

      const map = parseDockerInspect(JSON.stringify(inspectData), now)
      expect(map.get("worker-studio-ai")).toEqual({
        state: "failed",
        detail: "restarting",
        startedAt: null,
        restartCount: 5,
        exitCode: 1,
      })
    })

    it("parses exited status codes (0, 137, 143, 130 vs non-zero)", () => {
      const inspectData = [
        {
          Config: {
            Labels: { "com.docker.compose.service": "worker-render" },
          },
          State: {
            Status: "exited",
            ExitCode: 0,
            StartedAt: "2026-11-21T08:00:00Z",
          },
          RestartCount: 0,
        },
        {
          Config: {
            Labels: { "com.docker.compose.service": "desktop" },
          },
          State: {
            Status: "exited",
            ExitCode: 137,
            StartedAt: "2026-11-21T08:00:00Z",
          },
          RestartCount: 0,
        },
        {
          Config: {
            Labels: { "com.docker.compose.service": "worker-prompts" },
          },
          State: {
            Status: "exited",
            ExitCode: 1,
            StartedAt: "2026-11-21T08:00:00Z",
          },
          RestartCount: 0,
        },
      ]

      const map = parseDockerInspect(JSON.stringify(inspectData), now)
      expect(map.get("worker-render")?.state).toBe("stopped")
      expect(map.get("worker-render")?.detail).toBeNull()

      expect(map.get("desktop")?.state).toBe("stopped")
      expect(map.get("desktop")?.detail).toBeNull()

      expect(map.get("worker-prompts")?.state).toBe("failed")
      expect(map.get("worker-prompts")?.detail).toBe("exit 1")
    })

    it("parses migrate service exiting 0 as completed", () => {
      const inspectData = [
        {
          Config: {
            Labels: { "com.docker.compose.service": "migrate" },
          },
          State: {
            Status: "exited",
            ExitCode: 0,
            StartedAt: "2026-11-21T08:00:00Z",
          },
          RestartCount: 0,
        },
      ]

      const map = parseDockerInspect(JSON.stringify(inspectData), now)
      expect(map.get("migrate")).toEqual({
        state: "completed",
        detail: null,
        startedAt: null,
        restartCount: 0,
        exitCode: 0,
      })
    })

    it("ignores startedAt when year is 2000 or earlier (e.g. docker zero time)", () => {
      const inspectData = [
        {
          Config: {
            Labels: { "com.docker.compose.service": "web" },
          },
          State: {
            Status: "running",
            StartedAt: "0001-01-01T00:00:00Z",
            ExitCode: 0,
          },
        },
      ]

      const map = parseDockerInspect(JSON.stringify(inspectData), now)
      expect(map.get("web")?.startedAt).toBeNull()
    })

    it("skips entries without com.docker.compose.service label", () => {
      const inspectData = [
        {
          Config: {
            Labels: { "other.label": "foo" },
          },
          State: { Status: "running" },
        },
        {
          Config: {},
          State: { Status: "running" },
        },
      ]

      const map = parseDockerInspect(JSON.stringify(inspectData), now)
      expect(map.size).toBe(0)
    })
  })

  describe("parseSystemdShow", () => {
    it("parses active systemd service with unix timestamp", () => {
      const showText = `
LoadState=loaded
ActiveState=active
SubState=running
ExecMainStartTimestamp=@1732185600
NRestarts=3
ExecMainStatus=0
`
      const row = parseSystemdShow(showText)
      expect(row).toEqual({
        state: "running",
        detail: "running",
        startedAt: new Date(1732185600 * 1000),
        restartCount: 3,
        exitCode: 0,
      })
    })

    it("parses activating state as starting", () => {
      const showText = `
LoadState=loaded
ActiveState=activating
SubState=start-pre
ExecMainStartTimestamp=@1732185600
`
      const row = parseSystemdShow(showText)
      expect(row.state).toBe("starting")
      expect(row.detail).toBe("start-pre")
      expect(row.startedAt).toEqual(new Date(1732185600 * 1000))
    })

    it("parses failed state with exit status", () => {
      const showText = `
LoadState=loaded
ActiveState=failed
SubState=failed
ExecMainStatus=2
ExecMainStartTimestamp=@1732185600
`
      const row = parseSystemdShow(showText)
      expect(row.state).toBe("failed")
      expect(row.detail).toBe("failed")
      expect(row.startedAt).toBeNull() // Not running or starting
      expect(row.exitCode).toBe(2)
    })

    it("parses inactive state as stopped", () => {
      const showText = `
LoadState=loaded
ActiveState=inactive
SubState=dead
`
      const row = parseSystemdShow(showText)
      expect(row.state).toBe("stopped")
      expect(row.detail).toBe("dead")
      expect(row.startedAt).toBeNull()
    })

    it("parses not-found LoadState as unknown", () => {
      const showText = `
LoadState=not-found
ActiveState=inactive
SubState=dead
`
      const row = parseSystemdShow(showText)
      expect(row.state).toBe("unknown")
    })

    it("handles 0 or empty ExecMainStartTimestamp gracefully", () => {
      const showText = `
LoadState=loaded
ActiveState=active
SubState=running
ExecMainStartTimestamp=0
`
      const row = parseSystemdShow(showText)
      expect(row.startedAt).toBeNull()
    })
  })

  describe("buildStatusRows", () => {
    it("assembles rows for non-agent services and marks missing docker services as unknown (not created)", () => {
      const dockerMap = new Map<string, StatusRow>([
        [
          "db",
          {
            state: "running",
            detail: null,
            startedAt: now,
            restartCount: 0,
            exitCode: 0,
          },
        ],
      ])

      const systemdRows = new Map<string, StatusRow>([
        [
          "ai-office",
          {
            state: "running",
            detail: "running",
            startedAt: now,
            restartCount: 0,
            exitCode: 0,
          },
        ],
      ])

      const rows = buildStatusRows(dockerMap, systemdRows)

      // Excludes ops-agent
      expect(rows.has("ops-agent")).toBe(false)

      // Includes db from dockerMap
      expect(rows.get("db")?.state).toBe("running")

      // Includes ai-office from systemdRows
      expect(rows.get("ai-office")?.state).toBe("running")

      // Missing docker service is marked unknown ("not created")
      const webRow = rows.get("web")
      expect(webRow).toEqual({
        state: "unknown",
        detail: "not created",
        startedAt: null,
        restartCount: null,
        exitCode: null,
      })
    })
  })
})
