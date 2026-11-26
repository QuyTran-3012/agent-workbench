import fs from "node:fs"
import os from "node:os"
import path from "node:path"

export interface DatabaseEndpoint {
  host: string
  port?: number | string
  database: string
  role?: string
}

export interface TargetWithAliases extends DatabaseEndpoint {
  aliases?: DatabaseEndpoint[]
}

export interface DatabaseProvisionMetadata {
  confirmed: boolean
  testTarget: TargetWithAliases
  devTarget: TargetWithAliases
  environment?: string
}

export interface DumpEvidence {
  status: "success" | "failed" | string
  dumpPath: string
  target?: DatabaseEndpoint
  timestamp?: string
}

export interface ParsedEndpoint {
  host: string
  port: number
  database: string
  role?: string
}

let activeMetadata: DatabaseProvisionMetadata | null = null
let activeDumpEvidence: DumpEvidence | null = null

export function setTestDatabaseMetadata(metadata: DatabaseProvisionMetadata | null): void {
  activeMetadata = metadata
}

export function getTestDatabaseMetadata(): DatabaseProvisionMetadata | null {
  if (activeMetadata) {
    return activeMetadata
  }
  const envMeta = process.env.DATABASE_PROVISION_METADATA || process.env.TEST_DB_METADATA
  if (!envMeta) {
    return null
  }
  try {
    return JSON.parse(envMeta) as DatabaseProvisionMetadata
  } catch {
    return null
  }
}

export function setDumpEvidence(evidence: DumpEvidence | null): void {
  activeDumpEvidence = evidence
}

export function getDumpEvidence(): DumpEvidence | null {
  if (activeDumpEvidence) {
    return activeDumpEvidence
  }
  const envProof = process.env.DATABASE_DUMP_PROOF || process.env.DATABASE_DUMP_EVIDENCE
  if (envProof) {
    try {
      if (fs.existsSync(envProof)) {
        return JSON.parse(fs.readFileSync(envProof, "utf-8")) as DumpEvidence
      }
      return JSON.parse(envProof) as DumpEvidence
    } catch {
      return null
    }
  }
  const dumpPath = process.env.DATABASE_DUMP_PATH
  if (dumpPath) {
    return {
      status: "success",
      dumpPath,
    }
  }
  return null
}

export function resetTargetStateForTest(): void {
  activeMetadata = null
  activeDumpEvidence = null
}

export function parseDatabaseUrl(url: string): ParsedEndpoint {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch (err) {
    throw new Error(`Định dạng URL cơ sở dữ liệu không hợp lệ: ${(err as Error).message}`)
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

function normalizeHost(host: string): string {
  const lower = host.toLowerCase().replace(/^\[|\]$/g, "")
  if (lower === "127.0.0.1" || lower === "::1" || lower === "0.0.0.0") {
    return "localhost"
  }
  return lower
}

export function isEndpointMatch(actual: ParsedEndpoint, expected: DatabaseEndpoint): boolean {
  const expectedPort = expected.port ? Number(expected.port) : 5432
  if (actual.port !== expectedPort) {
    return false
  }
  if (actual.database !== expected.database) {
    return false
  }
  const normActual = normalizeHost(actual.host)
  const normExpected = normalizeHost(expected.host)
  if (normActual !== normExpected) {
    return false
  }
  if (expected.role && actual.role && actual.role !== expected.role) {
    return false
  }
  return true
}

export function matchesTargetOrAliases(actual: ParsedEndpoint, target: TargetWithAliases): boolean {
  if (isEndpointMatch(actual, target)) {
    return true
  }
  if (target.aliases && Array.isArray(target.aliases)) {
    for (const alias of target.aliases) {
      if (isEndpointMatch(actual, alias)) {
        return true
      }
    }
  }
  return false
}

export function validateTestDatabaseTarget(): { valid: boolean; url: string; endpoint: ParsedEndpoint } {
  const url = process.env.DATABASE_URL_TEST
  if (!url || !url.trim()) {
    throw new Error(
      "Dừng: DB test riêng chưa được cấp (DATABASE_URL_TEST chưa được cấu hình). " +
      "Không được tự động fallback về DB dev theo quy tắc an toàn dữ liệu và cách ly persistence (TASK-102)."
    )
  }

  const metadata = getTestDatabaseMetadata()
  if (!metadata) {
    throw new Error(
      "Dừng: Thiếu metadata cấp DB test. Yêu cầu metadata cấp DB test đã được xác nhận trước khi kết nối."
    )
  }

  if (!metadata.confirmed) {
    throw new Error(
      "Dừng: Metadata cấp DB test chưa được xác nhận (confirmed !== true). Chặn kết nối."
    )
  }

  if (!metadata.devTarget) {
    throw new Error(
      "Dừng: Thiếu cấu hình devTarget trong metadata cấp DB test. Yêu cầu đầy đủ devTarget để xác minh cách ly."
    )
  }

  const testEndpoint = parseDatabaseUrl(url)

  // 1. Kiểm tra từ chối đích dev và alias dev
  if (matchesTargetOrAliases(testEndpoint, metadata.devTarget)) {
    throw new Error(
      "Từ chối kết nối: Đích DATABASE_URL_TEST trùng với đích development hoặc alias của development được ghi nhận trong metadata!"
    )
  }

  // Đối chiếu trực tiếp với DATABASE_URL nếu có
  const devUrl = process.env.DATABASE_URL
  if (devUrl && devUrl.trim()) {
    const devEndpoint = parseDatabaseUrl(devUrl)
    if (isEndpointMatch(testEndpoint, devEndpoint)) {
      throw new Error(
        "Từ chối kết nối: Đích DATABASE_URL_TEST trùng với DATABASE_URL development hiện tại!"
      )
    }
  }

  // 2. Kiểm tra quy ước an toàn độc lập: tên test DB phải kết thúc bằng _test
  if (!/_test$/.test(testEndpoint.database)) {
    throw new Error(
      `Từ chối kết nối: Tên cơ sở dữ liệu test '${testEndpoint.database}' không hợp lệ. Yêu cầu tên cơ sở dữ liệu test phải kết thúc bằng '_test'.`
    )
  }

  // 3. Kiểm tra role riêng biệt cho DB test
  if (!testEndpoint.role) {
    throw new Error(
      "Từ chối kết nối: Thiếu thông tin role (user) trong DATABASE_URL_TEST. Yêu cầu chỉ định role rõ ràng cho DB test."
    )
  }

  if (metadata.devTarget.role && testEndpoint.role === metadata.devTarget.role) {
    throw new Error(
      `Từ chối kết nối: Role của DB test '${testEndpoint.role}' không được trùng với role của DB dev '${metadata.devTarget.role}'.`
    )
  }

  // 4. Kiểm tra endpoint/database/role theo danh sách đích test cho phép
  if (!metadata.testTarget || !matchesTargetOrAliases(testEndpoint, metadata.testTarget)) {
    throw new Error(
      "Từ chối kết nối: Đích DATABASE_URL_TEST không khớp với đích test cho phép hoặc alias hợp lệ trong metadata!"
    )
  }

  return {
    valid: true,
    url,
    endpoint: testEndpoint,
  }
}

export function requireDatabaseDump(targetUrl: string, expectedTarget?: DatabaseEndpoint): DumpEvidence {
  const evidence = getDumpEvidence()
  if (!evidence) {
    throw new Error(
      "Dừng: Chưa có bằng chứng dump database thành công trước thao tác DB. " +
      "Quy tắc an toàn yêu cầu dump database trước khi kết nối hoặc thao tác DB."
    )
  }

  if (evidence.status !== "success") {
    throw new Error(
      `Dừng: Bằng chứng dump ghi nhận trạng thái không thành công (${evidence.status}). Chặn thao tác DB.`
    )
  }

  if (!evidence.dumpPath || !fs.existsSync(evidence.dumpPath)) {
    throw new Error(
      `Dừng: Tệp dump không tồn tại trên hệ thống tệp tại đường dẫn: ${evidence.dumpPath}`
    )
  }

  const stat = fs.statSync(evidence.dumpPath)
  if (!stat.isFile()) {
    throw new Error(
      `Dừng: Đường dẫn dump không phải là một tệp hợp lệ: ${evidence.dumpPath}`
    )
  }
  if (stat.size === 0) {
    throw new Error(
      `Dừng: Tệp dump rỗng (size === 0). Cần bản dump hợp lệ trước khi thao tác DB: ${evidence.dumpPath}`
    )
  }

  const headerSize = Math.min(stat.size, 4096)
  const headerBuf = Buffer.alloc(headerSize)
  const fd = fs.openSync(evidence.dumpPath, "r")
  try {
    fs.readSync(fd, headerBuf, 0, headerSize, 0)
  } finally {
    fs.closeSync(fd)
  }
  if (!headerBuf.toString("utf-8").includes("PostgreSQL database dump")) {
    throw new Error(
      `Dừng: Tệp dump không có tiêu đề pg_dump hợp lệ ('PostgreSQL database dump'): ${evidence.dumpPath}`
    )
  }

  const targetEndpoint = parseDatabaseUrl(targetUrl)
  const targetToMatch = expectedTarget || evidence.target
  if (targetToMatch) {
    if (!isEndpointMatch(targetEndpoint, targetToMatch)) {
      throw new Error(
        "Dừng: Bằng chứng dump không khớp với đích database hiện tại. Dump sai đích!"
      )
    }
  } else {
    // Đối với dạng DATABASE_DUMP_PATH (không có trường target đi kèm):
    // Chỉ chấp nhận khi tệp metadata kế bên có chỉ định target hoặc tên tệp dump chứa tên database đích
    let matchedSibling = false
    const dumpFile = evidence.dumpPath
    const siblingJson = `${dumpFile}.json`
    const siblingAltJson = path.join(path.dirname(dumpFile), `${path.parse(dumpFile).name}.json`)
    for (const sibling of [siblingJson, siblingAltJson]) {
      if (fs.existsSync(sibling)) {
        try {
          const siblingMeta = JSON.parse(fs.readFileSync(sibling, "utf-8"))
          const sTarget = siblingMeta.target || siblingMeta
          if (sTarget && isEndpointMatch(targetEndpoint, sTarget)) {
            matchedSibling = true
            break
          }
        } catch {}
      }
    }

    if (!matchedSibling) {
      const baseName = path.basename(dumpFile).toLowerCase()
      if (!baseName.includes(targetEndpoint.database.toLowerCase())) {
        throw new Error(
          `Dừng: Bằng chứng dump từ DATABASE_DUMP_PATH (${dumpFile}) không xác định được đích ` +
          `hoặc không khớp với cơ sở dữ liệu mục tiêu '${targetEndpoint.database}'. ` +
          "Yêu cầu tên tệp dump phải chứa tên database hoặc có tệp metadata kế bên xác định target."
        )
      }
    }
  }

  return evidence
}

const LOCAL_CONFIG_KEYS = ["DATABASE_URL_TEST", "DATABASE_PROVISION_METADATA", "DATABASE_DUMP_PATH"] as const

/**
 * AI Office strips every DATABASE* variable from agent processes, so the runner also reads the test-DB
 * settings from ~/.config/mekong-contractors/test-db.json (outside git, mode 600). Variables already set win.
 * shortcut: one fixed path, no per-project lookup; upgrade when the worker hands test-DB settings to stages itself.
 */
export function loadLocalTestDbConfig(home: string = os.homedir()): string[] {
  const file = path.join(home, ".config", "mekong-contractors", "test-db.json")
  if (!fs.existsSync(file)) return []
  const config = JSON.parse(fs.readFileSync(file, "utf-8")) as Record<string, unknown>
  const loaded: string[] = []
  for (const key of LOCAL_CONFIG_KEYS) {
    const value = config[key]
    if (value === undefined || process.env[key]) continue
    process.env[key] = typeof value === "string" ? value : JSON.stringify(value)
    loaded.push(key)
  }
  return loaded
}

export function loadWorktreeTestEnv(envPath: string = path.resolve(process.cwd(), ".env")): boolean {
  if (process.env.DATABASE_URL_TEST || !fs.existsSync(envPath)) {
    return false
  }

  const lines = fs.readFileSync(envPath, "utf-8").split(/\r?\n/)
  let testUrl: string | undefined
  let devUrl: string | undefined
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const testMatch = /^DATABASE_URL_TEST\s*=\s*(.+)$/.exec(line)
    if (testMatch && !testUrl) {
      testUrl = testMatch[1].trim().replace(/^(['"])(.*)\1$/, "$2")
      continue
    }
    const devMatch = /^DATABASE_URL\s*=\s*(.+)$/.exec(line)
    if (devMatch && !devUrl) {
      devUrl = devMatch[1].trim().replace(/^(['"])(.*)\1$/, "$2")
    }
  }

  if (!testUrl) {
    return false
  }

  if (!devUrl) {
    throw new Error(
      "Dừng: Thiếu DATABASE_URL trong .env khi cấu hình DATABASE_URL_TEST. Không thể xác minh cách ly dev/test."
    )
  }

  const endpoint = parseDatabaseUrl(testUrl)
  const devEndpoint = parseDatabaseUrl(devUrl)
  const devIsWorktreeTestDb = devEndpoint.database.endsWith("_test")

  if (!devIsWorktreeTestDb) {
    if (
      normalizeHost(endpoint.host) === normalizeHost(devEndpoint.host) &&
      endpoint.port === devEndpoint.port &&
      endpoint.database === devEndpoint.database
    ) {
      throw new Error(
        "Từ chối kết nối: DATABASE_URL_TEST trùng host, port và database với DATABASE_URL development trong .env!"
      )
    }

    if (endpoint.role && devEndpoint.role && endpoint.role === devEndpoint.role) {
      throw new Error(
        `Từ chối kết nối: Role của DB test '${endpoint.role}' không được trùng với role của DB dev '${devEndpoint.role}' trong .env.`
      )
    }
  }

  process.env.DATABASE_URL_TEST = testUrl

  if (!process.env.DATABASE_PROVISION_METADATA && !process.env.TEST_DB_METADATA) {
    const metadata: DatabaseProvisionMetadata = {
      confirmed: true,
      testTarget: endpoint,
      devTarget: devIsWorktreeTestDb
        ? {
            host: devEndpoint.host,
            port: devEndpoint.port,
            database: devEndpoint.database.replace(/_test$/, "_dev"),
            role: devEndpoint.role ? `${devEndpoint.role}_dev_isolated` : "dev_isolated",
          }
        : {
            host: devEndpoint.host,
            port: devEndpoint.port,
            database: devEndpoint.database,
            role: devEndpoint.role,
          },
    }
    process.env.DATABASE_PROVISION_METADATA = JSON.stringify(metadata)
  }

  return true
}
