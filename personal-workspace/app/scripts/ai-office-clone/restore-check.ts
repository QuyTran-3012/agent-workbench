import "dotenv/config"
import * as fs from "node:fs"
import * as path from "node:path"
import { createDatabaseClient } from "../../src/server/db"
import { restoreBackup } from "../../src/modules/ai-office-clone/backup"

function parseArgs(): { dir: string } {
  const args = process.argv.slice(2)
  let dir = ""

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--dir" && args[i + 1]) {
      dir = path.resolve(args[i + 1])
      i++
    }
  }

  if (!dir) {
    // Find latest backup under backups/
    const defaultBackupsDir = path.join(process.cwd(), "backups")
    if (fs.existsSync(defaultBackupsDir)) {
      const entries = fs
        .readdirSync(defaultBackupsDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && d.name.startsWith("backup-"))
        .map((d) => path.join(defaultBackupsDir, d.name))
        .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)

      if (entries.length > 0) {
        dir = entries[0]
      }
    }
  }

  if (!dir) {
    throw new Error(
      "No backup directory specified. Use --dir <path> or run backup first."
    )
  }

  return { dir }
}

async function main() {
  const { dir } = parseArgs()
  console.info(`[ai-office-clone:restore-check] Verifying and restoring backup from: ${dir}`)

  const databaseUrl = process.env.DATABASE_URL_TEST
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL_TEST environment variable is required for restore-check. Refusing to fallback to DATABASE_URL."
    )
  }

  // restoreBackup verifies database name is 'personal_workspace_test' and checks all sha256 checksums
  // Connect to the test DB itself: the shared `prisma` client points at DATABASE_URL (dev).
  const db = createDatabaseClient(databaseUrl)
  try {
    await restoreBackup(db, dir, { databaseUrl })
  } finally {
    await db.$disconnect()
  }

  console.info(
    "[ai-office-clone:restore-check] Restore check PASSED: database verified as personal_workspace_test, all hashes matched and tables restored."
  )
}

main().catch((err) => {
  console.error("[ai-office-clone:restore-check] Restore check FAILED:", err)
  process.exitCode = 1
})
