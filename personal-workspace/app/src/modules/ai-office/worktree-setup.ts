import "server-only"

import fs from "node:fs"
import path from "node:path"
import { runNodeScript } from "./process"

/** Folders (relative to the worktree) that may hold a Node project; first match per folder wins. */
const NODE_DIRS = [".", "app"]

function findNpmCli(): string | null {
  const nodeDir = path.dirname(process.execPath)
  const candidates = [
    path.join(nodeDir, "node_modules", "npm", "bin", "npm-cli.js"), // Windows / nvm-windows
    path.join(nodeDir, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"), // Linux / macOS
  ]
  return candidates.find((c) => fs.existsSync(c)) ?? null
}

function snapshotFiles(rootDir: string): Set<string> {
  const files = new Set<string>()
  const walk = (currentDir: string) => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".git") continue
      const fullPath = path.join(currentDir, entry.name)
      if (entry.isDirectory()) {
        walk(fullPath)
      } else if (entry.isFile()) {
        files.add(path.relative(rootDir, fullPath).split(path.sep).join("/"))
      }
    }
  }
  walk(rootDir)
  return files
}

/**
 * Installs what git does not carry into a fresh worktree: node_modules and the Prisma client.
 * No .env is copied; scripts are skipped and generate gets a placeholder URL, so nothing secret is needed.
 * Python venvs are not handled here: tasks that need them must say so.
 */
export async function prepareWorktree(projectPath: string, signal?: AbortSignal): Promise<{ generated: string[] }> {
  const generated = new Set<string>()
  for (const rel of NODE_DIRS) {
    const dir = path.join(projectPath, rel)
    if (!fs.existsSync(path.join(dir, "package-lock.json"))) continue
    if (fs.existsSync(path.join(dir, "node_modules"))) continue
    const npmCli = findNpmCli()
    if (!npmCli) throw new Error("npm not found next to the Node binary running the worker")
    const before = snapshotFiles(projectPath)
    const install = await runNodeScript(npmCli, ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], {
      cwd: dir,
      timeoutMs: 10 * 60_000,
      signal,
    })
    if (install.exitCode !== 0) throw new Error(`npm ci failed in ${rel}: ${install.stderr.trim().slice(-300) || install.error}`)
    const prismaCli = path.join(dir, "node_modules", "prisma", "build", "index.js")
    if (fs.existsSync(path.join(dir, "prisma", "schema.prisma")) && fs.existsSync(prismaCli)) {
      const gen = await runNodeScript(prismaCli, ["generate"], {
        cwd: dir,
        timeoutMs: 5 * 60_000,
        signal,
        env: { DATABASE_URL: "postgresql://placeholder:placeholder@127.0.0.1:5432/placeholder" },
      })
      if (gen.exitCode !== 0) throw new Error(`prisma generate failed in ${rel}: ${gen.stderr.trim().slice(-300) || gen.error}`)
    }
    const after = snapshotFiles(projectPath)
    for (const file of after) {
      if (!before.has(file)) generated.add(file)
    }
  }
  return { generated: Array.from(generated).sort() }
}
