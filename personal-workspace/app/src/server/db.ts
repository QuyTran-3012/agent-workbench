import { createHash } from "node:crypto"
import { PrismaPg } from "@prisma/adapter-pg"
import { Prisma, PrismaClient } from "@/generated/prisma/client"

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient
  prismaCacheKey?: string
}
const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error("DATABASE_URL is required")

// Hot reload preserves globals after Prisma generate. An instance created before a
// model/field was added cannot serve the new delegates, even though TS compiles.
const modelShape = Object.entries(Prisma).filter(
  ([name]) => name === "ModelName" || name.endsWith("ScalarFieldEnum")
)
const cacheKey = createHash("sha256")
  .update(databaseUrl)
  .update(JSON.stringify(modelShape))
  .digest("hex")

export function createDatabaseClient(connectionString: string) {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: 10 }),
  })
}

export const prisma =
  process.env.NODE_ENV !== "production" &&
  globalForPrisma.prismaCacheKey === cacheKey &&
  globalForPrisma.prisma
    ? globalForPrisma.prisma
    : createDatabaseClient(databaseUrl)

if (process.env.NODE_ENV !== "production") {
  // Do not disconnect the previous instance here: in-flight requests may use it.
  globalForPrisma.prisma = prisma
  globalForPrisma.prismaCacheKey = cacheKey
}
