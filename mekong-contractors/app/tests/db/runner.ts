import { execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  loadLocalTestDbConfig,
  loadWorktreeTestEnv,
  parseDatabaseUrl,
  requireDatabaseDump,
  validateTestDatabaseTarget,
} from "./target"

const DISALLOWED_ARG_PREFIXES = ["--config", "--schema", "--url", "--root", "-c"]

export function assertNoForbiddenFlags(args: string[]): void {
  for (const arg of args) {
    const lower = arg.toLowerCase()
    let forbiddenToken: string | null = null

    if (lower === "--accept-data-loss" || lower.startsWith("--accept-data-loss=")) {
      forbiddenToken = "--accept-data-loss"
    } else if (/\breset\b/.test(lower)) {
      forbiddenToken = "reset"
    } else if (/\bdrop\b/.test(lower)) {
      forbiddenToken = "drop"
    }

    if (forbiddenToken) {
      throw new Error(
        `Từ chối thao tác DB: Lệnh chứa tham số bị cấm '${forbiddenToken}'. ` +
        "Các lệnh reset, drop, hoặc accept-data-loss bị nghiêm cấm theo quy tắc an toàn cơ sở dữ liệu."
      )
    }
  }
}

export interface RunnerPreconditionResult {
  command: string
  subcommand: string
  args: string[]
  dumpPath: string
}

export function checkPreconditions(command: string, extraArgs: string[] = []): RunnerPreconditionResult {
  assertNoForbiddenFlags(extraArgs)

  for (const arg of extraArgs) {
    for (const prefix of DISALLOWED_ARG_PREFIXES) {
      if (arg.startsWith(prefix)) {
        throw new Error(
          `Từ chối tham số không hợp lệ '${arg}': không được phép ghi đè cấu hình, schema, url hoặc root.`
        )
      }
    }
  }

  if (command === "integration") {
    for (const arg of extraArgs) {
      if (!arg.startsWith("-")) {
        throw new Error(
          `Từ chối tham số vị trí '${arg}' cho lệnh integration: không được thay đổi tệp kiểm thử tích hợp đã định sẵn.`
        )
      }
    }
  }

  switch (command) {
    case "migrate": {
      const devUrl = process.env.DATABASE_URL
      if (!devUrl || !devUrl.trim()) {
        throw new Error("DATABASE_URL is required for database operations in prisma.config.ts")
      }
      const dumpEvidence = requireDatabaseDump(devUrl)
      return {
        command,
        subcommand: "npx",
        args: ["prisma", "migrate", "dev", "--config", "prisma.config.ts", ...extraArgs],
        dumpPath: dumpEvidence.dumpPath,
      }
    }

    case "deploy": {
      const devUrl = process.env.DATABASE_URL
      if (!devUrl || !devUrl.trim()) {
        throw new Error("DATABASE_URL is required for database operations in prisma.config.ts")
      }
      const dumpEvidence = requireDatabaseDump(devUrl)
      return {
        command,
        subcommand: "npx",
        args: ["prisma", "migrate", "deploy", "--config", "prisma.config.ts", ...extraArgs],
        dumpPath: dumpEvidence.dumpPath,
      }
    }

    case "status": {
      const devUrl = process.env.DATABASE_URL
      if (!devUrl || !devUrl.trim()) {
        throw new Error("DATABASE_URL is required for database operations in prisma.config.ts")
      }
      const dumpEvidence = requireDatabaseDump(devUrl)
      return {
        command,
        subcommand: "npx",
        args: ["prisma", "migrate", "status", "--config", "prisma.config.ts", ...extraArgs],
        dumpPath: dumpEvidence.dumpPath,
      }
    }

    case "integration": {
      // Validates target isolation, confirmed metadata, and rejects dev target
      const { url } = validateTestDatabaseTarget()
      // Validates dump exists and matches test target
      const dumpEvidence = requireDatabaseDump(url)
      return {
        command,
        subcommand: "npx",
        args: ["vitest", "run", "tests/db/integration.test.ts", ...extraArgs],
        dumpPath: dumpEvidence.dumpPath,
      }
    }

    default:
      throw new Error(`Lệnh runner không hợp lệ: '${command}'. Cho phép: migrate, deploy, status, integration.`)
  }
}

export async function runCommand(subcommand: string, args: string[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(subcommand, args, {
      stdio: "inherit",
      shell: false,
    })

    child.on("error", (err) => {
      reject(err)
    })

    child.on("close", (code) => {
      resolve(code ?? 0)
    })
  })
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<void> {
  const [command, ...extraArgs] = argv

  if (!command) {
    console.error("[DB RUNNER] Lỗi: Cần cung cấp lệnh cần thực thi (migrate | deploy | status | integration).")
    process.exit(1)
  }

  try {
    if (command === "integration") {
      const loadedFromEnv = loadWorktreeTestEnv()
      if (loadedFromEnv) {
        if (
          !process.env.DATABASE_DUMP_PATH &&
          !process.env.DATABASE_DUMP_PROOF &&
          !process.env.DATABASE_DUMP_EVIDENCE
        ) {
          const testUrl = process.env.DATABASE_URL_TEST!
          const endpoint = parseDatabaseUrl(testUrl)
          if (endpoint.database.endsWith("_test")) {
            const dumpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-dump-"))
            const dumpFile = path.join(dumpDir, `${endpoint.database}.sql`)
            const parsedUrl = new URL(testUrl)
            const pgEnv: Record<string, string> = {
              PGHOST: endpoint.host,
              PGPORT: String(endpoint.port),
              PGDATABASE: endpoint.database,
            }
            if (endpoint.role) {
              pgEnv.PGUSER = endpoint.role
            }
            if (parsedUrl.password) {
              pgEnv.PGPASSWORD = decodeURIComponent(parsedUrl.password)
            }
            try {
              execFileSync("pg_dump", ["--schema-only", "-f", dumpFile], {
                env: { ...process.env, ...pgEnv },
                stdio: ["ignore", "ignore", "pipe"],
              })
            } catch (dumpErr) {
              const stderr = (dumpErr as { stderr?: Buffer | string }).stderr
              const detail = stderr ? stderr.toString().trim() : (dumpErr as Error).message
              throw new Error(`pg_dump thất bại: ${detail}`)
            }
            process.env.DATABASE_DUMP_PATH = dumpFile
          }
        }
      } else {
        loadLocalTestDbConfig()
      }
    }
    const result = checkPreconditions(command, extraArgs)
    console.log(`[DB RUNNER] Bằng chứng dump hợp lệ: ${result.dumpPath} (không ghi URL/credential)`)
    console.log(`[DB RUNNER] Khởi chạy subprocess: ${result.subcommand} ${result.args.join(" ")}`)

    const exitCode = await runCommand(result.subcommand, result.args)
    if (exitCode !== 0) {
      process.exit(exitCode)
    }
  } catch (err) {
    console.error(`[DB RUNNER] Chặn thao tác DB: ${(err as Error).message}`)
    process.exit(1)
  }
}

if (process.argv[1] && process.argv[1].endsWith("runner.ts")) {
  main()
}
