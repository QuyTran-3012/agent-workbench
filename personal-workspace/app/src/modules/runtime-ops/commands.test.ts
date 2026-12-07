import { describe, expect, it } from "vitest"
import {
  COMMAND_TIMEOUT_MS,
  buildCommand,
  buildChildEnv,
  buildDockerInspectCommand,
  buildDockerPsCommand,
  buildSystemdShowCommand,
  composeBase,
} from "./commands"
import { getService } from "./registry"

describe("runtime-ops commands", () => {
  it("exports standard timeout and compose base arguments", () => {
    expect(COMMAND_TIMEOUT_MS).toBe(120_000)
    expect(composeBase()).toEqual([
      "compose",
      "--profile",
      "muse",
      "--profile",
      "crawl",
      "--profile",
      "tts",
      "--profile",
      "prod",
    ])
  })

  describe("buildCommand - docker", () => {
    it("builds docker restart command", () => {
      const web = getService("web")!
      const spec = buildCommand(web, "restart")
      expect(spec).toEqual({
        file: "docker",
        args: [
          "compose",
          "--profile",
          "muse",
          "--profile",
          "crawl",
          "--profile",
          "tts",
          "--profile",
          "prod",
          "restart",
          "web",
        ],
      })
    })

    it("builds docker start command with up flags", () => {
      const worker = getService("worker-studio-ai")!
      const spec = buildCommand(worker, "start")
      expect(spec).toEqual({
        file: "docker",
        args: [
          "compose",
          "--profile",
          "muse",
          "--profile",
          "crawl",
          "--profile",
          "tts",
          "--profile",
          "prod",
          "up",
          "-d",
          "--no-build",
          "--no-deps",
          "worker-studio-ai",
        ],
      })
    })

    it("builds docker stop command", () => {
      const worker = getService("worker-studio-ai")!
      const spec = buildCommand(worker, "stop")
      expect(spec).toEqual({
        file: "docker",
        args: [
          "compose",
          "--profile",
          "muse",
          "--profile",
          "crawl",
          "--profile",
          "tts",
          "--profile",
          "prod",
          "stop",
          "worker-studio-ai",
        ],
      })
    })

    it("builds docker logs command with custom or default line counts", () => {
      const db = getService("db")!
      const specWithLines = buildCommand(db, "logs", 500)
      expect(specWithLines).toEqual({
        file: "docker",
        args: [
          "compose",
          "--profile",
          "muse",
          "--profile",
          "crawl",
          "--profile",
          "tts",
          "--profile",
          "prod",
          "logs",
          "--no-color",
          "--tail",
          "500",
          "db",
        ],
      })

      const specDefault = buildCommand(db, "logs")
      expect(specDefault).toEqual({
        file: "docker",
        args: [
          "compose",
          "--profile",
          "muse",
          "--profile",
          "crawl",
          "--profile",
          "tts",
          "--profile",
          "prod",
          "logs",
          "--no-color",
          "--tail",
          "200",
          "db",
        ],
      })
    })
  })

  describe("buildCommand - systemd", () => {
    it("builds systemctl restart command", () => {
      const aiOffice = getService("ai-office")!
      const spec = buildCommand(aiOffice, "restart")
      expect(spec).toEqual({
        file: "systemctl",
        args: ["--user", "restart", "personal-workspace-ai-office"],
      })
    })

    it("builds systemctl stop and start commands", () => {
      const aiOffice = getService("ai-office")!
      expect(buildCommand(aiOffice, "stop")).toEqual({
        file: "systemctl",
        args: ["--user", "stop", "personal-workspace-ai-office"],
      })
      expect(buildCommand(aiOffice, "start")).toEqual({
        file: "systemctl",
        args: ["--user", "start", "personal-workspace-ai-office"],
      })
    })

    it("builds journalctl logs command", () => {
      const aiOffice = getService("ai-office")!
      const spec = buildCommand(aiOffice, "logs", 1000)
      expect(spec).toEqual({
        file: "journalctl",
        args: [
          "--user",
          "-u",
          "personal-workspace-ai-office",
          "-n",
          "1000",
          "--no-pager",
          "-o",
          "short-iso",
        ],
      })
    })
  })

  describe("buildCommand validation", () => {
    it("throws when action is not allowed for the service", () => {
      const db = getService("db")!
      expect(() => buildCommand(db, "restart")).toThrow(
        'Action "restart" is not allowed for service "db"'
      )

      const web = getService("web")!
      expect(() => buildCommand(web, "stop")).toThrow(
        'Action "stop" is not allowed for service "web"'
      )
    })
  })

  describe("inspection command builders", () => {
    it("builds docker ps command", () => {
      expect(buildDockerPsCommand()).toEqual({
        file: "docker",
        args: [
          "compose",
          "--profile",
          "muse",
          "--profile",
          "crawl",
          "--profile",
          "tts",
          "--profile",
          "prod",
          "ps",
          "-a",
          "-q",
        ],
      })
    })

    it("builds docker inspect command", () => {
      expect(buildDockerInspectCommand(["cid1", "cid2"])).toEqual({
        file: "docker",
        args: ["inspect", "cid1", "cid2"],
      })
    })

    it("builds systemd show command", () => {
      expect(buildSystemdShowCommand("personal-workspace-ai-office")).toEqual({
        file: "systemctl",
        args: [
          "--user",
          "show",
          "personal-workspace-ai-office",
          "--property=ActiveState,SubState,ExecMainStartTimestamp,NRestarts,ExecMainStatus,LoadState",
          "--timestamp=unix",
        ],
      })
    })
  })

  describe("buildChildEnv", () => {
    it("preserves only allowed environment variables and drops others", () => {
      const mockEnv: NodeJS.ProcessEnv = {
        PATH: "/usr/bin:/bin",
        HOME: "/home/user",
        XDG_RUNTIME_DIR: "/run/user/1000",
        DBUS_SESSION_BUS_ADDRESS: "unix:path=/run/user/1000/bus",
        DATABASE_URL: "postgres://user:pass@localhost:5433/db",
        SECRET_TOKEN: "secret123",
        NODE_ENV: "production",
      }

      const filtered = buildChildEnv(mockEnv)
      expect(filtered).toEqual({
        PATH: "/usr/bin:/bin",
        HOME: "/home/user",
        XDG_RUNTIME_DIR: "/run/user/1000",
        DBUS_SESSION_BUS_ADDRESS: "unix:path=/run/user/1000/bus",
      })
      expect(filtered).not.toHaveProperty("DATABASE_URL")
      expect(filtered).not.toHaveProperty("SECRET_TOKEN")
      expect(filtered).not.toHaveProperty("NODE_ENV")
    })

    it("omits allowed keys if they are undefined in source env", () => {
      const minimalEnv: NodeJS.ProcessEnv = {
        PATH: "/usr/bin",
        NODE_ENV: "test",
      }
      const filtered = buildChildEnv(minimalEnv)
      expect(filtered).toEqual({
        PATH: "/usr/bin",
      })
    })
  })
})
