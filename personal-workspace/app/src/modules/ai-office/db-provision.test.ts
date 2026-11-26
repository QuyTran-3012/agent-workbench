import { describe, it, expect, vi, afterEach } from "vitest"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { dbKey, provisionProjectDb } from "./db-provision"
import { runHostCommand, type HostCommandRunner } from "./process"

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ai-office-db-prov-"))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    await fs.rm(dir, { recursive: true, force: true })
  }
})

function createFakeRunner(opts?: { gitIgnored?: boolean }) {
  const calls: { binary: string; args: string[]; input?: string }[] = []
  const run: HostCommandRunner = vi.fn(async (binary, args, runOpts) => {
    calls.push({ binary, args, input: (runOpts as { input?: string }).input })
    if (binary === "git" && args[0] === "check-ignore") {
      return {
        exitCode: opts?.gitIgnored ? 0 : 1,
        stdout: "",
        stderr: "",
        durationMs: 1,
        timedOut: false,
      }
    }
    if (binary === "git" && args[0] === "rev-parse") {
      return { exitCode: 128, stdout: "", stderr: "not a git repo", durationMs: 1, timedOut: false }
    }
    return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
  }) as unknown as HostCommandRunner
  return { run, calls }
}

describe("dbKey", () => {
  it("dbKey normalizes project keys", () => {
    expect(dbKey("mekong-contractors")).toBe("mekong_contractors")
    expect(dbKey("Personal Workspace")).toBe("personal_workspace")
  })
})

describe("provisionProjectDb", () => {
  it("writes compose file with postgres:17, 127.0.0.1 port and named volume", async () => {
    const root = await makeTempDir()
    const projectPath = path.join(root, "mekong-contractors")
    await fs.mkdir(projectPath, { recursive: true })
    const { run } = createFakeRunner()

    const result = await provisionProjectDb({
      key: "mekong-contractors",
      projectPath,
      run,
      isPortFree: async () => true,
    })

    expect(result.port).toBe(5434)
    expect(result.composeFile).toBe(path.join(projectPath, "docker-compose.db.yml"))

    const compose = await fs.readFile(result.composeFile, "utf8")
    expect(compose).toContain("image: postgres:17")
    expect(compose).toContain("127.0.0.1:5434:5432")
    expect(compose).toContain("mekong-contractors_db-data")
  })

  it("skips ports in use and ports claimed by other compose files", async () => {
    const root = await makeTempDir()
    const otherProj = path.join(root, "other-proj")
    const targetProj = path.join(root, "target-proj")
    await fs.mkdir(otherProj, { recursive: true })
    await fs.mkdir(targetProj, { recursive: true })
    await fs.writeFile(
      path.join(otherProj, "docker-compose.db.yml"),
      'services:\n  db:\n    ports:\n      - "127.0.0.1:5434:5432"\n',
      "utf8"
    )
    const { run } = createFakeRunner()

    const result = await provisionProjectDb({
      key: "target-proj",
      projectPath: targetProj,
      run,
      isPortFree: async (port) => port !== 5435,
    })

    expect(result.port).toBe(5436)
  })

  it("reuses existing compose port and passwords on second run", async () => {
    const root = await makeTempDir()
    const projectPath = path.join(root, "mekong-contractors")
    await fs.mkdir(projectPath, { recursive: true })
    const { run } = createFakeRunner()

    const first = await provisionProjectDb({
      key: "mekong-contractors",
      projectPath,
      run,
      isPortFree: async () => true,
    })

    const envDbPath = path.join(projectPath, ".env.db")
    const envBefore = await fs.readFile(envDbPath, "utf8")
    const statBefore = await fs.stat(envDbPath)

    // Small delay so mtime would differ if the file were rewritten
    await new Promise((r) => setTimeout(r, 20))

    const second = await provisionProjectDb({
      key: "mekong-contractors",
      projectPath,
      run,
      isPortFree: async () => false, // existing compose port must be reused without rescanning
    })

    const envAfter = await fs.readFile(envDbPath, "utf8")
    const statAfter = await fs.stat(envDbPath)
    expect(second.port).toBe(first.port)
    expect(second.urls).toEqual(first.urls)
    expect(envAfter).toBe(envBefore)
    expect(statAfter.mtimeMs).toBe(statBefore.mtimeMs)
  })

  it("sql goes through stdin, never argv", async () => {
    const root = await makeTempDir()
    const projectPath = path.join(root, "mekong-contractors")
    await fs.mkdir(projectPath, { recursive: true })
    const { run, calls } = createFakeRunner()

    const result = await provisionProjectDb({
      key: "mekong-contractors",
      projectPath,
      run,
      isPortFree: async () => true,
    })

    const envDb = await fs.readFile(path.join(projectPath, ".env.db"), "utf8")
    const passwords = envDb
      .split(/\r?\n/)
      .filter((l) => l.includes("="))
      .map((l) => l.split("=")[1])

    expect(passwords.length).toBe(3)
    for (const call of calls) {
      const joinedArgs = call.args.join(" ")
      for (const pw of passwords) {
        expect(joinedArgs).not.toContain(pw)
      }
    }

    const psqlCall = calls.find((c) => c.binary === "docker" && c.args.includes("psql"))
    expect(psqlCall).toBeDefined()
    expect(psqlCall!.input).toContain("CREATE ROLE")
    expect(psqlCall!.input).toContain("mekong_contractors_dev")
    expect(psqlCall!.input).toContain("mekong_contractors_test")
    expect(psqlCall!.input).toContain("mekong_contractors_shadow")
    expect(psqlCall!.input).toContain("REVOKE CONNECT")
    expect(result.urls.dev).toContain("mekong_contractors_dev")
  })

  it("writes .env.db with mode 600 and gitignores it", async () => {
    const root = await makeTempDir()
    const projectPath = path.join(root, "mekong-contractors")
    await fs.mkdir(projectPath, { recursive: true })
    const { run } = createFakeRunner({ gitIgnored: false })

    await provisionProjectDb({
      key: "mekong-contractors",
      projectPath,
      run,
      isPortFree: async () => true,
    })

    const envDbPath = path.join(projectPath, ".env.db")
    const stat = await fs.stat(envDbPath)
    expect(stat.mode & 0o777).toBe(0o600)

    const envDb = await fs.readFile(envDbPath, "utf8")
    expect(envDb).toContain("POSTGRES_PASSWORD=")
    expect(envDb).toContain("DB_PASSWORD_MEKONG_CONTRACTORS=")
    expect(envDb).toContain("DB_PASSWORD_MEKONG_CONTRACTORS_TESTER=")

    const gitignore = await fs.readFile(path.join(projectPath, ".gitignore"), "utf8")
    expect(gitignore.split(/\r?\n/)).toContain(".env.db")
  })

  it.skipIf(process.env.AI_OFFICE_DOCKER_TESTS !== "1")(
    "real container comes up and tester cannot connect to <key>_dev",
    async () => {
      const root = await makeTempDir()
      const projectPath = path.join(root, "aiotest")
      await fs.mkdir(projectPath, { recursive: true })

      try {
        const result = await provisionProjectDb({
          key: "aiotest",
          projectPath,
          run: runHostCommand,
        })

        // Tester should not be able to connect to aiotest_dev
        const res = await runHostCommand(
          "docker",
          [
            "compose",
            "-f",
            result.composeFile,
            "-p",
            "aiotest-db",
            "exec",
            "-T",
            "db",
            "psql",
            result.urls.dev.replace("aiotest:", "aiotest_tester:"),
            "-c",
            "SELECT 1",
          ],
          { cwd: projectPath }
        )
        expect(res.exitCode).not.toBe(0)
      } finally {
        await runHostCommand(
          "docker",
          ["compose", "-f", path.join(projectPath, "docker-compose.db.yml"), "-p", "aiotest-db", "down", "-v"],
          { cwd: projectPath }
        )
      }
    }
  )
})
