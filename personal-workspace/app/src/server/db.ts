import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@/generated/prisma/client"

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }
const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error("DATABASE_URL is required")

export function createDatabaseClient(connectionString: string) {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: 10 }),
  })
}

export const prisma =
  globalForPrisma.prisma ?? createDatabaseClient(databaseUrl)

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma
