import { spawn } from "node:child_process"
import { loadWorktreeTestEnv, validateTestDatabaseTarget } from "./target"

const DISALLOWED_ARG_PREFIXES = ["--config", "--schema", "--url", "--root", "-c"]

export function isResettableDatabase(databaseName?: string): boolean {
  return Boolean(databaseName && /(?:_test|_shadow)$/.test(databaseName))
}

export function assertNoForbiddenFlags(args: string[], targetDatabase?: string): void {
  if (isResettableDatabase(targetDatabase)) {
    return
  }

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
        "Các lệnh reset, drop, hoặc accept-data-loss chỉ được phép trên database có tên kết thúc bằng '_test' hoặc '_shadow'."
      )
    }
  }
}

export interface RunnerPreconditionResult {
  command: string
  subcommand: string
  args: string[]
  targetDatabase: string
}

const PRISMA_COMMANDS: Record<string, string[]> = {
  migrate: ["prisma", "migrate", "dev", "--config", "prisma.config.ts"],
  deploy: ["prisma", "migrate", "deploy", "--config", "prisma.config.ts"],
  status: ["prisma", "migrate", "status", "--config", "prisma.config.ts"],
}

export function checkPreconditions(command: string, extraArgs: string[] = []): RunnerPreconditionResult {
  for (const arg of extraArgs) {
    for (const prefix of DISALLOWED_ARG_PREFIXES) {
      if (arg.startsWith(prefix)) {
        const flagName = arg.split("=")[0]
        throw new Error(
          `Từ chối tham số không hợp lệ '${flagName}': không được phép ghi đè cấu hình, schema, url hoặc root.`
        )
      }
    }
  }

  if (command === "integration") {
    for (const arg of extraArgs) {
      if (!arg.startsWith("-")) {
        const safeArg = arg.includes("://") ? "<redacted>" : arg
        throw new Error(
          `Từ chối tham số vị trí '${safeArg}' cho lệnh integration: không được thay đổi tệp kiểm thử tích hợp đã định sẵn.`
        )
      }
    }
  }

  const prismaBaseArgs = PRISMA_COMMANDS[command]
  if (!prismaBaseArgs && command !== "integration") {
    throw new Error(`Lệnh runner không hợp lệ: '${command}'. Cho phép: migrate, deploy, status, integration.`)
  }

  const { endpoint } = validateTestDatabaseTarget()
  assertNoForbiddenFlags(extraArgs, endpoint.database)

  return {
    command,
    subcommand: "npx",
    args: prismaBaseArgs
      ? [...prismaBaseArgs, ...extraArgs]
      : ["vitest", "run", "tests/db/integration.test.ts", ...extraArgs],
    targetDatabase: endpoint.database,
  }
}

export async function runCommand(
  subcommand: string,
  args: string[],
  env: NodeJS.ProcessEnv = process.env
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(subcommand, args, {
      stdio: "inherit",
      shell: false,
      env,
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
    loadWorktreeTestEnv()
    const result = checkPreconditions(command, extraArgs)
    console.log(`[DB RUNNER] Đích DB test hợp lệ: ${result.targetDatabase} (không ghi URL/credential)`)
    console.log(`[DB RUNNER] Khởi chạy subprocess: ${result.subcommand} ${result.args.join(" ")}`)

    const childEnv: NodeJS.ProcessEnv =
      command === "integration"
        ? process.env
        : { ...process.env, DATABASE_URL: process.env.DATABASE_URL_TEST }

    const exitCode = await runCommand(result.subcommand, result.args, childEnv)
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
