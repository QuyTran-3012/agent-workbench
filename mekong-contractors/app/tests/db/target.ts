import fs from "node:fs"
import path from "node:path"

export const REQUIRED_TEST_DATABASE_NAME = "mekong_contractors_test"

export interface ParsedEndpoint {
  host: string
  port: number
  database: string
  role?: string
}

export function parseDatabaseUrl(url: string): ParsedEndpoint {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error("Định dạng URL cơ sở dữ liệu không hợp lệ.")
  }

  for (const key of parsed.searchParams.keys()) {
    if (/^(host|hostaddr|port|user|dbname|database|options|service|password)$/i.test(key)) {
      throw new Error(
        `URL cơ sở dữ liệu chứa tham số truy vấn nguy hiểm có thể ghi đè endpoint: ${key}`
      )
    }
  }

  const host = parsed.hostname.toLowerCase()
  const port = parsed.port ? parseInt(parsed.port, 10) : 5432
  const database = parsed.pathname.replace(/^\//, "").split("?")[0]
  const role = parsed.username ? decodeURIComponent(parsed.username) : undefined
  return { host, port, database, role }
}

export function validateTestDatabaseTarget(): { valid: boolean; url: string; endpoint: ParsedEndpoint } {
  const url = process.env.DATABASE_URL_TEST
  if (!url || !url.trim()) {
    throw new Error(
      "Dừng: DB test riêng chưa được cấp (DATABASE_URL_TEST chưa được cấu hình). " +
      "Không được tự động fallback về DB dev theo quy tắc an toàn dữ liệu và cách ly persistence (TASK-102)."
    )
  }

  const testEndpoint = parseDatabaseUrl(url)

  if (testEndpoint.database !== REQUIRED_TEST_DATABASE_NAME) {
    throw new Error(
      `Từ chối kết nối: Tên cơ sở dữ liệu test '${testEndpoint.database}' không hợp lệ. ` +
      `Yêu cầu tên cơ sở dữ liệu của DATABASE_URL_TEST phải là '${REQUIRED_TEST_DATABASE_NAME}'.`
    )
  }

  if (!testEndpoint.role) {
    throw new Error(
      "Từ chối kết nối: Thiếu thông tin role (user) trong DATABASE_URL_TEST. Yêu cầu chỉ định role rõ ràng cho DB test."
    )
  }

  return {
    valid: true,
    url,
    endpoint: testEndpoint,
  }
}

function parseEnvValue(lines: string[], key: string): string | undefined {
  const pattern = new RegExp(`^${key}\\s*=\\s*(.+)$`)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const match = pattern.exec(line)
    if (match) {
      const value = match[1].trim().replace(/^(['"])(.*)\1$/, "$2").trim()
      if (value) {
        return value
      }
    }
  }
  return undefined
}

export function loadWorktreeTestEnv(envPath: string = path.resolve(process.cwd(), ".env")): boolean {
  if (!fs.existsSync(envPath)) {
    return false
  }

  const lines = fs.readFileSync(envPath, "utf-8").split(/\r?\n/)
  let loaded = false

  if (!process.env.DATABASE_URL_TEST) {
    const testUrl = parseEnvValue(lines, "DATABASE_URL_TEST")
    if (testUrl) {
      process.env.DATABASE_URL_TEST = testUrl
      loaded = true
    }
  }

  if (!process.env.SHADOW_DATABASE_URL) {
    const shadowUrl = parseEnvValue(lines, "SHADOW_DATABASE_URL")
    if (shadowUrl) {
      process.env.SHADOW_DATABASE_URL = shadowUrl
      loaded = true
    }
  }

  return loaded
}
