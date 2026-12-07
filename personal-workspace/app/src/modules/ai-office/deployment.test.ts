import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { HostCommandRunner } from "./process"
import { deployConfigOf, deployProject, deploymentSkipReason, type DeployDeps } from "./deployment"

vi.mock("server-only", () => ({}))

let root: string
let projectPath: string
let appDir: string

const config = { composeFile: "docker-compose.app.yml", projectName: "mekong-contractors-app", appDir: "app", port: 3200 }
const projectDb = { key: "mekong-contractors", port: 5434, composeFile: "x", urls: { dev: "d", test: "t", shadow: "s" } }

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-deploy-"))
  projectPath = path.join(root, "wt", "mekong-contractors")
  appDir = path.join(projectPath, "app")
  fs.mkdirSync(appDir, { recursive: true })
  fs.writeFileSync(path.join(projectPath, "docker-compose.app.yml"), "services: {}\n")
  fs.writeFileSync(path.join(appDir, "Dockerfile"), "FROM scratch\n")
  fs.writeFileSync(path.join(appDir, "package-lock.json"), "{}")
})
afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

function setup(over: Partial<DeployDeps> = {}, dockerExit = 0) {
  const order: string[] = []
  const dockerCalls: { args: string[]; cwd: string }[] = []
  const run = vi.fn(async (bin: string, args: string[], o: { cwd: string }) => {
    if (bin === "docker") {
      dockerCalls.push({ args, cwd: o.cwd })
      order.push("docker")
      return { exitCode: dockerExit, stdout: "", stderr: dockerExit ? "build failed: boom" : "", durationMs: 1, timedOut: false }
    }
    return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
  }) as unknown as HostCommandRunner
  const deps: DeployDeps = {
    provision: (async () => {
      order.push("provision")
      return projectDb
    }) as never,
    prepare: (async () => {
      order.push("prepare")
      return { generated: [] }
    }) as never,
    syncDb: (async () => {
      order.push("sync")
      return { kind: "up-to-date" }
    }) as never,
    writeEnv: (async () => {
      order.push("env")
      return { missing: [] }
    }) as never,
    healthCheck: async () => {
      order.push("health")
      return true
    },
    ...over,
  }
  const deploy = () =>
    deployProject(
      { project: { id: "p1", key: "mekong-contractors", repoRoot: "/repo/mekong-contractors" }, integrationWorktree: path.join(root, "wt"), projectDir: "mekong-contractors/", config, storageRoot: path.join(root, "st"), sha: "abc123", run },
      deps
    )
  return { deploy, order, dockerCalls }
}

describe("deployConfigOf", () => {
  it("reads deployConfig.deploy and validates names and paths", () => {
    expect(deployConfigOf({ deployConfig: null })).toBeNull()
    expect(deployConfigOf({ deployConfig: { integrationBranch: "x" } })).toBeNull()
    expect(deployConfigOf({ deployConfig: { deploy: config } })).toEqual(config)
    expect(() => deployConfigOf({ deployConfig: { deploy: { ...config, projectName: "Bad Name" } } })).toThrow(/compose project/)
    expect(() => deployConfigOf({ deployConfig: { deploy: { ...config, composeFile: "../x.yml" } } })).toThrow(/compose/)
    expect(() => deployConfigOf({ deployConfig: { deploy: { ...config, appDir: "../app" } } })).toThrow(/app/)
  })
})

describe("deployProject", () => {
  it("syncs the dev DB, writes the env, then rebuilds only the app compose project, then checks health", async () => {
    const { deploy, order, dockerCalls } = setup()
    const res = await deploy()
    expect(res).toEqual({ status: "deployed", sha: "abc123", projectName: "mekong-contractors-app", port: 3200 })
    expect(order).toEqual(["provision", "prepare", "sync", "env", "docker", "health"])
    expect(dockerCalls).toHaveLength(1)
    expect(dockerCalls[0].args).toEqual([
      "compose", "-p", "mekong-contractors-app", "-f", path.join(projectPath, "docker-compose.app.yml"), "up", "-d", "--build", "--remove-orphans",
    ])
    expect(dockerCalls[0].args.some((a) => /down|volume|rm|prune|db/.test(a))).toBe(false)
  })

  it("skips quietly when the shared branch has no compose file or Dockerfile yet", async () => {
    fs.rmSync(path.join(projectPath, "docker-compose.app.yml"))
    const a = await setup().deploy()
    expect(a).toMatchObject({ status: "skipped" })
    fs.writeFileSync(path.join(projectPath, "docker-compose.app.yml"), "services: {}\n")
    fs.rmSync(path.join(appDir, "Dockerfile"))
    const b = await setup().deploy()
    expect(b).toMatchObject({ status: "skipped" })
  })

  it("fails (and never runs docker) when a destructive migration needs approval, the dev DB was restored, or env is missing", async () => {
    const needs = setup({ syncDb: (async () => ({ kind: "needs-approval", migrations: [{ name: "2026_drop", statements: ["DROP TABLE x"] }] })) as never })
    expect(await needs.deploy()).toMatchObject({ status: "failed", reason: expect.stringContaining("2026_drop") })
    expect(needs.dockerCalls).toHaveLength(0)

    const restored = setup({ syncDb: (async () => ({ kind: "restored", dump: "/d.sql", error: "boom" })) as never })
    expect(await restored.deploy()).toMatchObject({ status: "failed", reason: expect.stringContaining("khôi phục") })
    expect(restored.dockerCalls).toHaveLength(0)

    const missing = setup({ writeEnv: (async () => ({ missing: [{ key: "API_KEY", comment: "" }] })) as never })
    expect(await missing.deploy()).toMatchObject({ status: "failed", reason: expect.stringContaining("API_KEY") })
    expect(missing.dockerCalls).toHaveLength(0)
  })

  it("reports a docker build failure and an unhealthy app without throwing", async () => {
    const bad = setup({}, 1)
    expect(await bad.deploy()).toMatchObject({ status: "failed", reason: expect.stringContaining("boom") })
    const unhealthy = setup({ healthCheck: async () => false })
    expect(await unhealthy.deploy()).toMatchObject({ status: "failed", reason: expect.stringContaining("không trả lời") })
  })

  it("reinstalls dependencies only when the lockfile changed", async () => {
    const marker = path.join(appDir, "node_modules", ".deploy-lock-sha")
    await setup().deploy()
    expect(fs.existsSync(marker)).toBe(true) // first deploy records the lockfile it installed for
    fs.writeFileSync(path.join(appDir, "node_modules", "kept.txt"), "x")
    await setup().deploy()
    expect(fs.existsSync(path.join(appDir, "node_modules", "kept.txt"))).toBe(true) // same lockfile: node_modules is reused
    fs.writeFileSync(path.join(appDir, "package-lock.json"), '{"changed":true}')
    await setup().deploy()
    expect(fs.existsSync(path.join(appDir, "node_modules", "kept.txt"))).toBe(false) // lockfile changed: reinstall from scratch
    expect(fs.existsSync(marker)).toBe(true)
  })

  it("deploymentSkipReason names what is missing and is null when everything is there", () => {
    const input = { integrationWorktree: path.join(root, "wt"), projectDir: "mekong-contractors/", config }
    expect(deploymentSkipReason(input)).toBeNull()
    fs.rmSync(path.join(appDir, "Dockerfile"))
    expect(deploymentSkipReason(input)).toContain("Dockerfile")
    fs.rmSync(path.join(projectPath, "docker-compose.app.yml"))
    expect(deploymentSkipReason(input)).toContain("docker-compose.app.yml")
  })
})
