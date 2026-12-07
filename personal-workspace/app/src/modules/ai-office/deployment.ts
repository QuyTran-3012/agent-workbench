import "server-only"

import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { provisionProjectDb } from "./db-provision"
import { syncDevDb } from "./dev-db-sync"
import { writeEnvFiles } from "./env-writer"
import type { HostCommandRunner } from "./process"
import { prepareWorktree } from "./worktree-setup"

const NAME_RE = /^[a-z0-9][a-z0-9_-]*$/
const REL_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/
const BUILD_TIMEOUT_MS = 15 * 60_000

export interface DeployConfig {
  /** Compose file, relative to the project folder (for example `docker-compose.app.yml`). */
  composeFile: string
  /** Compose project name; only the services of this project are touched. */
  projectName: string
  /** App folder relative to the project folder; default `app`. */
  appDir: string
  /** Port the app listens on at 127.0.0.1, used for the health check. */
  port?: number
}

/** `deployConfig.deploy` of a project, or null when no deployment is configured. */
export function deployConfigOf(project: { deployConfig?: unknown }): DeployConfig | null {
  const cfg = project.deployConfig
  const raw = cfg && typeof cfg === "object" ? (cfg as { deploy?: unknown }).deploy : undefined
  if (!raw || typeof raw !== "object") return null
  const d = raw as Record<string, unknown>
  if (typeof d.composeFile !== "string" || typeof d.projectName !== "string") return null
  const composeFile = d.composeFile.trim()
  const projectName = d.projectName.trim()
  const appDir = typeof d.appDir === "string" && d.appDir.trim() ? d.appDir.trim() : "app"
  if (!REL_RE.test(composeFile) || composeFile.includes("..")) throw new Error(`Tên file compose không hợp lệ: '${composeFile}'`)
  if (!NAME_RE.test(projectName)) throw new Error(`Tên compose project không hợp lệ: '${projectName}'`)
  if (!REL_RE.test(appDir) || appDir.includes("..")) throw new Error(`Thư mục app không hợp lệ: '${appDir}'`)
  const port = typeof d.port === "number" && Number.isInteger(d.port) && d.port > 0 && d.port < 65536 ? d.port : undefined
  return { composeFile, projectName, appDir, port }
}

function projectPathOf(integrationWorktree: string, projectDir: string): string {
  return projectDir ? path.join(integrationWorktree, projectDir.replace(/\/+$/, "")) : integrationWorktree
}

/** Why there is nothing to deploy yet (no compose file or Dockerfile on the shared branch), or null when there is. */
export function deploymentSkipReason(opts: { integrationWorktree: string; projectDir: string; config: DeployConfig }): string | null {
  const projectPath = projectPathOf(opts.integrationWorktree, opts.projectDir)
  if (!fs.existsSync(path.join(projectPath, opts.config.composeFile))) return `chưa có ${opts.config.composeFile} trong nhánh chung`
  if (!fs.existsSync(path.join(projectPath, opts.config.appDir, "Dockerfile"))) return `chưa có ${opts.config.appDir}/Dockerfile trong nhánh chung`
  return null
}

export type DeployResult =
  | { status: "skipped"; reason: string }
  | { status: "deployed"; sha: string; projectName: string; port?: number }
  | { status: "failed"; reason: string }

export interface DeployDeps {
  provision?: typeof provisionProjectDb
  syncDb?: typeof syncDevDb
  writeEnv?: typeof writeEnvFiles
  prepare?: typeof prepareWorktree
  /** Resolves true when the app answers on the configured port. */
  healthCheck?: (port: number) => Promise<boolean>
}

async function defaultHealthCheck(port: number): Promise<boolean> {
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(3000) })
      if (res.status < 500) return true
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  return false
}

/** Reinstalls dependencies of the integration worktree when its lockfile changed since the last install. */
async function refreshDependencies(projectPath: string, appDir: string, prepare: typeof prepareWorktree) {
  const lock = path.join(appDir, "package-lock.json")
  const marker = path.join(appDir, "node_modules", ".deploy-lock-sha")
  if (fs.existsSync(lock)) {
    const sha = crypto.createHash("sha256").update(fs.readFileSync(lock)).digest("hex")
    const previous = fs.existsSync(marker) ? fs.readFileSync(marker, "utf8").trim() : ""
    if (previous !== sha) fs.rmSync(path.join(appDir, "node_modules"), { recursive: true, force: true })
    await prepare(projectPath)
    fs.mkdirSync(path.dirname(marker), { recursive: true })
    fs.writeFileSync(marker, sha)
  } else {
    await prepare(projectPath)
  }
}

/**
 * Stage Deployment: brings the project's dev database up to date with the shared branch and rebuilds the app container.
 * Only `docker compose` runs, only for the configured compose project, and nothing here touches the database
 * container or its volume. A failure is returned (never thrown): the task that triggered it stays COMPLETED.
 */
export async function deployProject(
  opts: {
    project: { id: string; key: string; repoRoot: string }
    integrationWorktree: string
    /** Path prefix of the project folder inside the repository ("" or "folder/"). */
    projectDir: string
    config: DeployConfig
    storageRoot: string
    sha: string
    run: HostCommandRunner
  },
  deps: DeployDeps = {}
): Promise<DeployResult> {
  const { project, config, run } = opts
  const projectPath = projectPathOf(opts.integrationWorktree, opts.projectDir)
  const composePath = path.join(projectPath, config.composeFile)
  const appDir = path.join(projectPath, config.appDir)
  const skip = deploymentSkipReason(opts)
  if (skip) return { status: "skipped", reason: skip }

  try {
    const db = await (deps.provision ?? provisionProjectDb)({ key: project.key, projectPath: project.repoRoot, run })
    await refreshDependencies(projectPath, appDir, deps.prepare ?? prepareWorktree)

    const sync = await (deps.syncDb ?? syncDevDb)({ db, appDirInMain: appDir, storageRoot: opts.storageRoot, approvedMigrations: [], run })
    if (sync.kind === "needs-approval") {
      return { status: "failed", reason: `migration phá dữ liệu cần bạn duyệt trước khi deploy: ${sync.migrations.map((m) => m.name).join(", ")}` }
    }
    if (sync.kind === "restored") {
      return { status: "failed", reason: `migration DB dev lỗi và đã khôi phục từ ${sync.dump}: ${sync.error.slice(0, 200)}` }
    }

    // The file read by the container must hold the DEV url. writeEnvFiles writes the test file first and the dev file
    // second; pointing both at the same folder leaves the dev values, which is what the running app needs.
    const env = await (deps.writeEnv ?? writeEnvFiles)({
      db,
      appDirInWorktree: appDir,
      appDirInMain: appDir,
      key: project.key,
      storageRoot: opts.storageRoot,
      run,
    })
    if (env.missing.length > 0) {
      return { status: "failed", reason: `thiếu biến môi trường để chạy app: ${env.missing.map((m) => m.key).join(", ")}` }
    }

    const up = await run("docker", ["compose", "-p", config.projectName, "-f", composePath, "up", "-d", "--build", "--remove-orphans"], {
      cwd: projectPath,
      timeoutMs: BUILD_TIMEOUT_MS,
    })
    if (up.exitCode !== 0) {
      return { status: "failed", reason: `docker compose up lỗi (${up.exitCode}): ${(up.stderr || up.stdout).trim().slice(-400)}` }
    }
    if (config.port) {
      const healthy = await (deps.healthCheck ?? defaultHealthCheck)(config.port)
      if (!healthy) return { status: "failed", reason: `app đã build nhưng không trả lời ở cổng ${config.port}` }
    }
    return { status: "deployed", sha: opts.sha, projectName: config.projectName, port: config.port }
  } catch (err) {
    return { status: "failed", reason: (err as Error).message.slice(0, 400) }
  }
}
