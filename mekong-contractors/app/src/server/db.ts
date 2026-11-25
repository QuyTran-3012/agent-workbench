import { createHash } from "node:crypto"
import { PrismaPg } from "@prisma/adapter-pg"
import { Prisma, PrismaClient } from "@/generated/prisma/client"

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient
  prismaCacheKey?: string
}

let productionClient: PrismaClient | undefined
let productionCacheKey: string | undefined

export type DatabaseClientFactory = (connectionString: string, maxConnections?: number) => PrismaClient
let clientFactory: DatabaseClientFactory = createDatabaseClient

export function setClientFactoryForTest(factory: DatabaseClientFactory): void {
  clientFactory = factory
}

export function resetPrismaClientForTest(): void {
  productionClient = undefined
  productionCacheKey = undefined
  globalForPrisma.prisma = undefined
  globalForPrisma.prismaCacheKey = undefined
  clientFactory = createDatabaseClient
}

export function getDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to initialize database client")
  }
  return databaseUrl
}

export function createDatabaseClient(connectionString: string, maxConnections = 10): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: maxConnections }),
  })
}

export function getPrismaClient(): PrismaClient {
  const databaseUrl = getDatabaseUrl()

  const modelShape = Object.entries(Prisma).filter(
    ([name]) => name === "ModelName" || name.endsWith("ScalarFieldEnum")
  )
  const cacheKey = createHash("sha256")
    .update(databaseUrl)
    .update(JSON.stringify(modelShape))
    .digest("hex")

  if (process.env.NODE_ENV === "production") {
    if (productionClient && productionCacheKey === cacheKey) {
      return productionClient
    }
    const client = clientFactory(databaseUrl)
    productionClient = client
    productionCacheKey = cacheKey
    return client
  }

  if (
    globalForPrisma.prismaCacheKey === cacheKey &&
    globalForPrisma.prisma
  ) {
    return globalForPrisma.prisma
  }

  const client = clientFactory(databaseUrl)
  globalForPrisma.prisma = client
  globalForPrisma.prismaCacheKey = cacheKey

  return client
}

// Proxy wrapper so importing @/server/db does not fail at load time when DATABASE_URL is not set,
// but throws clearly on first property/query access.
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient()
    const value = (client as unknown as Record<string | symbol, unknown>)[prop]
    if (typeof value === "function") {
      return value.bind(client)
    }
    return value
  },
})
