import "dotenv/config"
import * as path from "node:path"
import { prisma } from "../../src/server/db"
import { createBackup } from "../../src/modules/ai-office-clone/backup"
import { DEFAULT_ARTIFACTS_ROOT } from "../../src/modules/ai-office-clone/artifacts"

function parseArgs(): { outDir: string; artifactsRoot?: string } {
  const args = process.argv.slice(2)
  let outDir = path.join(process.cwd(), "backups", `backup-${Date.now()}`)
  let artifactsRoot: string | undefined

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--out-dir" && args[i + 1]) {
      outDir = path.resolve(args[i + 1])
      i++
    } else if (args[i] === "--artifacts-root" && args[i + 1]) {
      artifactsRoot = path.resolve(args[i + 1])
      i++
    }
  }

  return { outDir, artifactsRoot }
}

async function main() {
  const { outDir, artifactsRoot } = parseArgs()
  console.info(`[ai-office-clone:backup] Creating backup at: ${outDir}`)

  const manifest = await createBackup(prisma, {
    outDir,
    artifactsRoot: artifactsRoot ?? DEFAULT_ARTIFACTS_ROOT,
  })

  const totalRows = manifest.tables.reduce((acc, t) => acc + t.rows, 0)
  console.info(
    `[ai-office-clone:backup] Completed successfully: ${manifest.tables.length} tables (${totalRows} rows), ${manifest.artifacts.length} artifacts.`
  )
  console.info(`[ai-office-clone:backup] Latest migration: ${manifest.latestMigration}`)
  console.info(`[ai-office-clone:backup] Manifest written to: ${path.join(outDir, "manifest.json")}`)
}

main()
  .catch((err) => {
    console.error("[ai-office-clone:backup] Error creating backup:", err)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
