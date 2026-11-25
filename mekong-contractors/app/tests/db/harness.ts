import { createDatabaseClient } from "@/server/db"
import { PrismaClient } from "@/generated/prisma/client"

export interface TestDatabaseConfig {
  url: string | null
  isConfigured: boolean
}

/**
 * Integration Test Harness (TASK-102)
 *
 * Rules and Safety Guarantees:
 * - "Dừng nếu DB test riêng chưa được cấp": requireTestDatabase() halts immediately when
 *   DATABASE_URL_TEST is not configured, strictly preventing any fallback to development DB.
 * - Non-destructive / Zero-mutation verification: When DATABASE_URL_TEST is unset, this harness
 *   runs purely in memory. No database connections are made, no schema operations occur,
 *   and no tables are mutated or deleted. No database dump is required because no database is accessed.
 * - Live queries are strictly guarded under describe.skipIf(!isTestDbConfigured()).
 */

/**
 * Reads test database configuration from environment.
 * Strict isolation rule: Tests must ONLY run against a dedicated test database (DATABASE_URL_TEST).
 * Never fall back to the development database.
 */
export function getTestDatabaseConfig(): TestDatabaseConfig {
  const url = process.env.DATABASE_URL_TEST || null
  return {
    url,
    isConfigured: Boolean(url && url.trim().length > 0),
  }
}

export function isTestDbConfigured(): boolean {
  return getTestDatabaseConfig().isConfigured
}

/**
 * Halts if dedicated test DB is not provided.
 * Enforces rule: "Dừng nếu DB test riêng chưa được cấp. Không được fallback về DB dev."
 */
export function requireTestDatabase(): string {
  const { url, isConfigured } = getTestDatabaseConfig()
  if (!isConfigured || !url) {
    throw new Error(
      "Dừng: DB test riêng chưa được cấp (DATABASE_URL_TEST chưa được cấu hình). " +
      "Không được tự động fallback về DB dev theo quy tắc an toàn dữ liệu và cách ly persistence (TASK-102)."
    )
  }
  return url
}

/**
 * Creates an isolated PrismaClient connected to the dedicated test database.
 */
export function createTestPrismaClient(): PrismaClient {
  const url = requireTestDatabase()
  return createDatabaseClient(url, 5)
}
