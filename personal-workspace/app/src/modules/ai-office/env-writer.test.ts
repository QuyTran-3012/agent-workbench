import { describe, it, expect, vi, afterEach } from "vitest"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import type { ProjectDb } from "./db-provision"
import type { HostCommandRunner } from "./process"
import {
  DB_ENV_KEYS,
  loadProjectSecrets,
  readEnvExample,
  saveProjectSecrets,
  writeEnvFiles,
} from "./env-writer"

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ai-office-env-writer-"))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    await fs.rm(dir, { recursive: true, force: true })
  }
})

function makeProjectDb(): ProjectDb {
  return {
    key: "mekong-contractors",
    port: 5434,
    composeFile: "/tmp/docker-compose.db.yml",
    urls: {
      dev: "postgresql://mekong_contractors:devpass@127.0.0.1:5434/mekong_contractors_dev",
      test: "postgresql://mekong_contractors_tester:testpass@127.0.0.1:5434/mekong_contractors_test",
      shadow: "postgresql://mekong_contractors_tester:testpass@127.0.0.1:5434/mekong_contractors_shadow",
    },
  }
}

function createFakeRunner(opts?: { gitIgnored?: boolean }) {
  const calls: { binary: string; args: string[]; cwd?: string }[] = []
  const run: HostCommandRunner = vi.fn(async (binary, args, runOpts) => {
    calls.push({ binary, args, cwd: runOpts?.cwd })
    if (binary === "git" && args[0] === "check-ignore") {
      return {
        exitCode: opts?.gitIgnored ? 0 : 1,
        stdout: "",
        stderr: "",
        durationMs: 1,
        timedOut: false,
      }
    }
    return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
  }) as unknown as HostCommandRunner
  return { run, calls }
}

function parseEnv(content: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith("#")) continue
    const idx = line.indexOf("=")
    if (idx <= 0) continue
    out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim()
  }
  return out
}

describe("readEnvExample", () => {
  it("ignores comments and blanks", async () => {
    const dir = await makeTempDir()
    await fs.writeFile(
      path.join(dir, ".env.example"),
      "# note\n\nFOO=\n",
      "utf8"
    )

    const entries = await readEnvExample(dir)
    expect(entries).toEqual([{ key: "FOO", comment: "note" }])
  })

  it("returns empty list when .env.example is missing", async () => {
    const dir = await makeTempDir()
    const entries = await readEnvExample(dir)
    expect(entries).toEqual([])
  })
})

describe("loadProjectSecrets / saveProjectSecrets", () => {
  it("merges secrets and writes env.json with mode 0600", async () => {
    const storageRoot = await makeTempDir()
    await saveProjectSecrets("mekong-contractors", storageRoot, { FOO: "bar" })
    await saveProjectSecrets("mekong-contractors", storageRoot, { BAZ: "qux" })

    const loaded = await loadProjectSecrets("mekong-contractors", storageRoot)
    expect(loaded).toEqual({ FOO: "bar", BAZ: "qux" })

    const stat = await fs.stat(
      path.join(storageRoot, "secrets", "mekong-contractors", "env.json")
    )
    expect(stat.mode & 0o777).toBe(0o600)
  })
})

describe("writeEnvFiles", () => {
  it("no example file yields DB keys only", async () => {
    const root = await makeTempDir()
    const appDirInWorktree = path.join(root, "wt", "app")
    const appDirInMain = path.join(root, "main", "app")
    const storageRoot = path.join(root, "storage")
    await fs.mkdir(appDirInWorktree, { recursive: true })
    await fs.mkdir(appDirInMain, { recursive: true })
    const db = makeProjectDb()
    const { run } = createFakeRunner({ gitIgnored: true })

    const res = await writeEnvFiles({
      db,
      appDirInWorktree,
      appDirInMain,
      key: "mekong-contractors",
      storageRoot,
      run,
    })

    expect(res.missing).toEqual([])
    const wtEnv = parseEnv(await fs.readFile(path.join(appDirInWorktree, ".env"), "utf8"))
    const mainEnv = parseEnv(await fs.readFile(path.join(appDirInMain, ".env"), "utf8"))
    expect(Object.keys(wtEnv).sort()).toEqual([...DB_ENV_KEYS].sort())
    expect(wtEnv.DATABASE_URL).toBe(db.urls.test)
    expect(wtEnv.DATABASE_URL_TEST).toBe(db.urls.test)
    expect(wtEnv.SHADOW_DATABASE_URL).toBe(db.urls.shadow)
    expect(mainEnv.DATABASE_URL).toBe(db.urls.dev)
  })

  it("worktree env points at test and shadow, main env at dev", async () => {
    const root = await makeTempDir()
    const appDirInWorktree = path.join(root, "wt", "app")
    const appDirInMain = path.join(root, "main", "app")
    const storageRoot = path.join(root, "storage")
    await fs.mkdir(appDirInWorktree, { recursive: true })
    await fs.mkdir(appDirInMain, { recursive: true })
    await fs.writeFile(
      path.join(appDirInWorktree, ".env.example"),
      "DATABASE_URL=\nDATABASE_URL_TEST=\nSHADOW_DATABASE_URL=\nOPENAI_API_KEY=\n",
      "utf8"
    )
    await saveProjectSecrets("mekong-contractors", storageRoot, {
      OPENAI_API_KEY: "secret-val",
    })
    const db = makeProjectDb()
    const { run } = createFakeRunner({ gitIgnored: true })

    const res = await writeEnvFiles({
      db,
      appDirInWorktree,
      appDirInMain,
      key: "mekong-contractors",
      storageRoot,
      run,
    })

    expect(res.missing).toEqual([])
    const wtEnv = parseEnv(await fs.readFile(path.join(appDirInWorktree, ".env"), "utf8"))
    const mainEnv = parseEnv(await fs.readFile(path.join(appDirInMain, ".env"), "utf8"))

    expect(wtEnv).toEqual({
      DATABASE_URL: db.urls.test,
      DATABASE_URL_TEST: db.urls.test,
      SHADOW_DATABASE_URL: db.urls.shadow,
      OPENAI_API_KEY: "secret-val",
    })
    expect(mainEnv).toEqual({
      DATABASE_URL: db.urls.dev,
      DATABASE_URL_TEST: db.urls.test,
      SHADOW_DATABASE_URL: db.urls.shadow,
      OPENAI_API_KEY: "secret-val",
    })
  })

  it("does not create the app folder in the worktree when the task has not scaffolded it yet", async () => {
    const root = await makeTempDir()
    const appDirInWorktree = path.join(root, "wt", "app")
    const appDirInMain = path.join(root, "main", "app")
    const { run } = createFakeRunner({ gitIgnored: true })

    const res = await writeEnvFiles({
      db: makeProjectDb(),
      appDirInWorktree,
      appDirInMain,
      key: "mekong-contractors",
      storageRoot: path.join(root, "storage"),
      run,
    })

    expect(res.missing).toEqual([])
    await expect(fs.stat(appDirInWorktree)).rejects.toThrow()
  })

  it("does not create the app folder in main when it does not exist there yet", async () => {
    const root = await makeTempDir()
    const appDirInWorktree = path.join(root, "wt", "app")
    const appDirInMain = path.join(root, "main", "app")
    await fs.mkdir(appDirInWorktree, { recursive: true })
    await fs.writeFile(path.join(appDirInWorktree, ".env.example"), "DATABASE_URL=\n", "utf8")
    const { run } = createFakeRunner({ gitIgnored: true })

    const res = await writeEnvFiles({
      db: makeProjectDb(),
      appDirInWorktree,
      appDirInMain,
      key: "mekong-contractors",
      storageRoot: path.join(root, "storage"),
      run,
    })

    expect(res.missing).toEqual([])
    await expect(fs.stat(path.join(appDirInWorktree, ".env"))).resolves.toBeTruthy()
    await expect(fs.stat(appDirInMain)).rejects.toThrow()
  })

  it("reports missing non-DB keys and writes nothing", async () => {
    const root = await makeTempDir()
    const appDirInWorktree = path.join(root, "wt", "app")
    const appDirInMain = path.join(root, "main", "app")
    const storageRoot = path.join(root, "storage")
    await fs.mkdir(appDirInWorktree, { recursive: true })
    await fs.mkdir(appDirInMain, { recursive: true })
    await fs.writeFile(
      path.join(appDirInWorktree, ".env.example"),
      "DATABASE_URL=\n# Gemini key\nGEMINI_API_KEY=\n",
      "utf8"
    )
    const db = makeProjectDb()
    const { run } = createFakeRunner({ gitIgnored: false })

    const res = await writeEnvFiles({
      db,
      appDirInWorktree,
      appDirInMain,
      key: "mekong-contractors",
      storageRoot,
      run,
    })

    expect(res.missing).toEqual([{ key: "GEMINI_API_KEY", comment: "Gemini key" }])
    await expect(fs.access(path.join(appDirInWorktree, ".env"))).rejects.toThrow()
    await expect(fs.access(path.join(appDirInMain, ".env"))).rejects.toThrow()
    await expect(fs.access(path.join(appDirInWorktree, ".gitignore"))).rejects.toThrow()
    await expect(fs.access(path.join(appDirInMain, ".gitignore"))).rejects.toThrow()
  })

  it("gitignores .env before writing when not ignored", async () => {
    const root = await makeTempDir()
    const appDirInWorktree = path.join(root, "wt", "app")
    const appDirInMain = path.join(root, "main", "app")
    const storageRoot = path.join(root, "storage")
    await fs.mkdir(appDirInWorktree, { recursive: true })
    await fs.mkdir(appDirInMain, { recursive: true })
    const db = makeProjectDb()
    const { run, calls } = createFakeRunner({ gitIgnored: false })

    await writeEnvFiles({
      db,
      appDirInWorktree,
      appDirInMain,
      key: "mekong-contractors",
      storageRoot,
      run,
    })

    expect(calls.some((c) => c.binary === "git" && c.args[0] === "check-ignore")).toBe(true)
    const wtGitignore = await fs.readFile(path.join(appDirInWorktree, ".gitignore"), "utf8")
    const mainGitignore = await fs.readFile(path.join(appDirInMain, ".gitignore"), "utf8")
    expect(wtGitignore.split(/\r?\n/)).toContain(".env")
    expect(mainGitignore.split(/\r?\n/)).toContain(".env")
  })

  it("keeps unknown keys already in main .env", async () => {
    const root = await makeTempDir()
    const appDirInWorktree = path.join(root, "wt", "app")
    const appDirInMain = path.join(root, "main", "app")
    const storageRoot = path.join(root, "storage")
    await fs.mkdir(appDirInWorktree, { recursive: true })
    await fs.mkdir(appDirInMain, { recursive: true })
    await fs.writeFile(
      path.join(appDirInWorktree, ".env.example"),
      "DATABASE_URL=\nAPI_KEY=\n",
      "utf8"
    )
    await fs.writeFile(
      path.join(appDirInMain, ".env"),
      "CUSTOM_LOCAL_FLAG=true\nDATABASE_URL=old\n",
      "utf8"
    )
    await saveProjectSecrets("mekong-contractors", storageRoot, { API_KEY: "k123" })
    const db = makeProjectDb()
    const { run } = createFakeRunner({ gitIgnored: true })

    await writeEnvFiles({
      db,
      appDirInWorktree,
      appDirInMain,
      key: "mekong-contractors",
      storageRoot,
      run,
    })

    const mainEnv = parseEnv(await fs.readFile(path.join(appDirInMain, ".env"), "utf8"))
    expect(mainEnv.CUSTOM_LOCAL_FLAG).toBe("true")
    expect(mainEnv.DATABASE_URL).toBe(db.urls.dev)
    expect(mainEnv.API_KEY).toBe("k123")
  })
})
