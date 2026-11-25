import { createDatabaseClient } from "@/server/db"
import type { PrismaClient } from "@/generated/prisma/client"
import {
  requireDatabaseDump,
  resetTargetStateForTest,
  validateTestDatabaseTarget,
} from "./target"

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
  resetTargetStateForTest()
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
  // 1. Validate target isolation & confirmation first
  const { url } = validateTestDatabaseTarget()
  // 2. Validate dump proof exists and points to real file for target
  requireDatabaseDump(url)

  return testClientFactory(url, 5)
}
