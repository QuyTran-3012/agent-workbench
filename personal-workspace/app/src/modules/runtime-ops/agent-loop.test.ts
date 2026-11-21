import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ExecFn } from "./exec"
import type { ExecSpec } from "./commands"
import { createOpsAgent } from "./agent-loop"
import * as repo from "./repository"
import type { CommandView } from "./types"

vi.mock("./repository", () => ({
  claimNextCommand: vi.fn(),
  finishCommand: vi.fn(),
  upsertStatuses: vi.fn(),
  touchAgentHeartbeat: vi.fn(),
  expireStaleCommands: vi.fn(),
  cleanupOldCommands: vi.fn(),
}))

function makeCommand(overrides: Partial<CommandView>): CommandView {
  return {
    id: "cmd-1",
    serviceId: "worker-studio-ai",
    action: "restart",
    lines: null,
    status: "running",
    requestedAt: new Date().toISOString(),
    startedAt: new Date().toISOString(),
    finishedAt: null,
    output: null,
    error: null,
    ...overrides,
  }
}

describe("createOpsAgent agent loop", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("claimed docker restart runs the expected args then finishCommand ok", async () => {
    const executedSpecs: ExecSpec[] = []
    const fakeExec: ExecFn = async (spec) => {
      executedSpecs.push(spec)
      return { ok: true, code: 0, stdout: "restarted", stderr: "", timedOut: false }
    }

    vi.mocked(repo.claimNextCommand).mockResolvedValueOnce(
      makeCommand({ serviceId: "worker-studio-ai", action: "restart" })
    )

    const agent = createOpsAgent({
      exec: fakeExec,
      cwd: "/test/cwd",
      env: { PATH: "/bin" },
      log: () => {},
    })

    const processed = await agent.processNextCommand()
    expect(processed).toBe(true)

    // Verify docker compose restart worker-studio-ai was executed
    expect(executedSpecs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          file: "docker",
          args: expect.arrayContaining(["restart", "worker-studio-ai"]),
        }),
      ])
    )

    // Verify finishCommand ok was called
    expect(repo.finishCommand).toHaveBeenCalledWith(
      "cmd-1",
      expect.objectContaining({
        ok: true,
        output: "restarted",
        error: null,
      }),
      expect.anything()
    )
  })

  it("failing exec -> finishCommand with ok false", async () => {
    const fakeExec: ExecFn = async (spec) => {
      if (spec.args.includes("restart")) {
        return {
          ok: false,
          code: 1,
          stdout: "",
          stderr: "container failed to restart",
          timedOut: false,
        }
      }
      return { ok: true, code: 0, stdout: "", stderr: "", timedOut: false }
    }

    vi.mocked(repo.claimNextCommand).mockResolvedValueOnce(
      makeCommand({ id: "cmd-2", serviceId: "worker-studio-ai", action: "restart" })
    )

    const agent = createOpsAgent({
      exec: fakeExec,
      cwd: "/test/cwd",
      env: {},
      log: () => {},
    })

    const processed = await agent.processNextCommand()
    expect(processed).toBe(true)

    expect(repo.finishCommand).toHaveBeenCalledWith(
      "cmd-2",
      expect.objectContaining({
        ok: false,
        error: "container failed to restart",
      }),
      expect.anything()
    )
  })

  it("all-workers restarts only running workers in registry order and then ai-office", async () => {
    const executedSpecs: ExecSpec[] = []

    // Simulate docker ps returning container IDs
    const fakeExec: ExecFn = async (spec) => {
      executedSpecs.push(spec)

      if (spec.args.includes("ps")) {
        return { ok: true, code: 0, stdout: "cid1 cid2", stderr: "", timedOut: false }
      }

      if (spec.file === "docker" && spec.args[0] === "inspect") {
        // Return inspect json where worker-studio-ai is running, worker-render is exited (stopped), worker-prompts is unhealthy
        const inspectJson = JSON.stringify([
          {
            Config: { Labels: { "com.docker.compose.service": "worker-studio-ai" } },
            State: { Status: "running", Health: { Status: "healthy" } },
          },
          {
            Config: { Labels: { "com.docker.compose.service": "worker-render" } },
            State: { Status: "exited", ExitCode: 0 },
          },
          {
            Config: { Labels: { "com.docker.compose.service": "worker-prompts" } },
            State: { Status: "running", Health: { Status: "unhealthy" } },
          },
        ])
        return { ok: true, code: 0, stdout: inspectJson, stderr: "", timedOut: false }
      }

      if (spec.file === "systemctl" && spec.args.includes("show")) {
        return {
          ok: true,
          code: 0,
          stdout: "ActiveState=active\nSubState=running\n",
          stderr: "",
          timedOut: false,
        }
      }

      // restart commands
      return { ok: true, code: 0, stdout: "ok", stderr: "", timedOut: false }
    }

    vi.mocked(repo.claimNextCommand).mockResolvedValueOnce(
      makeCommand({ id: "cmd-3", serviceId: "all-workers", action: "restart" })
    )

    const agent = createOpsAgent({
      exec: fakeExec,
      cwd: "/test/cwd",
      env: {},
      log: () => {},
    })

    const processed = await agent.processNextCommand()
    expect(processed).toBe(true)

    // Filter specs that were restart commands
    const restartSpecs = executedSpecs.filter(
      (s) => s.args.includes("restart")
    )

    // We expect:
    // 1. worker-studio-ai (running)
    // 2. worker-prompts (unhealthy)
    // 3. ai-office (systemd)
    // worker-render was exited (stopped) and other workers were not present (unknown/not created), so only these 3 are restarted!
    expect(restartSpecs.length).toBe(3)
    expect(restartSpecs[0].file).toBe("docker")
    expect(restartSpecs[0].args).toContain("worker-studio-ai")

    expect(restartSpecs[1].file).toBe("docker")
    expect(restartSpecs[1].args).toContain("worker-prompts")

    expect(restartSpecs[2].file).toBe("systemctl")
    expect(restartSpecs[2].args).toEqual(["--user", "restart", "personal-workspace-ai-office"])

    expect(repo.finishCommand).toHaveBeenCalledWith(
      "cmd-3",
      expect.objectContaining({
        ok: true,
        output: expect.stringContaining("worker-studio-ai: ok"),
        error: null,
      }),
      expect.anything()
    )
  })

  it("disallowed command never reaches exec", async () => {
    const executedSpecs: ExecSpec[] = []
    const fakeExec: ExecFn = async (spec) => {
      executedSpecs.push(spec)
      return { ok: true, code: 0, stdout: "", stderr: "", timedOut: false }
    }

    // "db" only allows "logs", not "restart"
    vi.mocked(repo.claimNextCommand).mockResolvedValueOnce(
      makeCommand({ id: "cmd-4", serviceId: "db", action: "restart" })
    )

    const agent = createOpsAgent({
      exec: fakeExec,
      cwd: "/test/cwd",
      env: {},
      log: () => {},
    })

    const processed = await agent.processNextCommand()
    expect(processed).toBe(true)

    // Exec was never called
    expect(executedSpecs).toHaveLength(0)

    // finishCommand was called with not allowed
    expect(repo.finishCommand).toHaveBeenCalledWith(
      "cmd-4",
      expect.objectContaining({
        ok: false,
        error: "not allowed",
      }),
      expect.anything()
    )
  })

  it("refreshStatus writes systemd rows and heartbeat even when docker ps fails", async () => {
    const fakeExec: ExecFn = async (spec) => {
      if (spec.file === "docker") {
        return {
          ok: false,
          code: 1,
          stdout: "",
          stderr: "Cannot connect to the Docker daemon at unix:///var/run/docker.sock\nIs the docker daemon running?",
          timedOut: false,
        }
      }

      if (spec.file === "systemctl" && spec.args.includes("show")) {
        return {
          ok: true,
          code: 0,
          stdout: "ActiveState=active\nSubState=running\nExecMainStartTimestamp=@1700000000\n",
          stderr: "",
          timedOut: false,
        }
      }

      return { ok: true, code: 0, stdout: "", stderr: "", timedOut: false }
    }

    const agent = createOpsAgent({
      exec: fakeExec,
      cwd: "/test/cwd",
      env: {},
      log: () => {},
    })

    await agent.refreshStatus()

    expect(repo.upsertStatuses).toHaveBeenCalledTimes(1)
    const rows = vi.mocked(repo.upsertStatuses).mock.calls[0][0] as Map<
      string,
      { state: string; detail: string | null }
    >

    // Docker services have unknown state with the first line of stderr
    const dbRow = rows.get("db")
    expect(dbRow).toBeDefined()
    expect(dbRow?.state).toBe("unknown")
    expect(dbRow?.detail).toBe(
      "Cannot connect to the Docker daemon at unix:///var/run/docker.sock"
    )

    // Systemd service ai-office has running state
    const aiOfficeRow = rows.get("ai-office")
    expect(aiOfficeRow).toBeDefined()
    expect(aiOfficeRow?.state).toBe("running")

    // Heartbeat was updated
    expect(repo.touchAgentHeartbeat).toHaveBeenCalledTimes(1)
  })
})
