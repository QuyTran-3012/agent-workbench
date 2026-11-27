import { createDatabaseClient } from "@/server/db"
import type { PrismaClient } from "@/generated/prisma/client"
import { validateTestDatabaseTarget } from "./target"

export * from "./target"

export interface TestDatabaseConfig {
  url: string | null
  isConfigured: boolean
}

export type TestClientFactory = (url: string, maxConnections?: number) => PrismaClient
let testClientFactory: TestClientFactory = createDatabaseClient

export function setTestClientFactoryForTest(factory: TestClientFactory): void {
  testClientFactory = factory
}

export function restoreTestClientFactoryForTest(): void {
  testClientFactory = createDatabaseClient
}

export function resetHarnessForTest(): void {
  testClientFactory = createDatabaseClient
}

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

export function requireTestDatabase(): string {
  const result = validateTestDatabaseTarget()
  return result.url
}

export function createTestPrismaClient(): PrismaClient {
  const { url } = validateTestDatabaseTarget()
  return testClientFactory(url, 5)
}
