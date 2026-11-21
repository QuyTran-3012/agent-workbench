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

/**
 * Installs what git does not carry into a fresh worktree: node_modules and the Prisma client.
 * No .env is copied; scripts are skipped and generate gets a placeholder URL, so nothing secret is needed.
 * Python venvs are not handled here: tasks that need them must say so.
 */
export async function prepareWorktree(wtPath: string, signal?: AbortSignal): Promise<void> {
  for (const rel of NODE_DIRS) {
    const dir = path.join(wtPath, rel)
    if (!fs.existsSync(path.join(dir, "package-lock.json"))) continue
    if (fs.existsSync(path.join(dir, "node_modules"))) return
    const npmCli = findNpmCli()
    if (!npmCli) throw new Error("npm not found next to the Node binary running the worker")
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
    return
  }
}
