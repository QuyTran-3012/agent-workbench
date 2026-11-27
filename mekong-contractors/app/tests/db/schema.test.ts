import { describe, expect, it, vi } from "vitest"
import { Prisma, PrismaClient } from "@/generated/prisma/client"
import {
  createDatabaseClient,
  getDatabaseUrl,
  prisma,
  resetPrismaClientForTest,
  setClientFactoryForTest,
} from "@/server/db"

describe("Database Persistence & Schema Integrity (TASK-102)", () => {
  it("defines all core domain models in Prisma schema", () => {
    const modelNames = Object.values(Prisma.ModelName) as string[]

    const requiredModels = [
      // Better Auth models
      "User",
      "Session",
      "Account",
      "Verification",
      // Contractor domain models
      "Contractor",
      "ContractorMember",
      // Showcase post & revision models (BF-02)
      "ShowcasePost",
      "PostRevision",
      "PostMedia",
      // Guest comment models (BF-04)
      "Comment",
      "CommentMedia",
      // Customer verification & favorites (BF-08, BF-09)
      "VerificationRequest",
      "VerificationResponse",
      "Favorite",
      // Internal work, quotation & progress (BF-05, BF-06)
      "ConstructionRequest",
      "Quotation",
      "Project",
      "ProgressUpdate",
      "PublicProgress",
      // Governance
      "AuditLog",
    ]

    for (const model of requiredModels) {
      expect(modelNames).toContain(model)
    }
  })

  it("exports createDatabaseClient factory function using PrismaPg adapter", () => {
    const client = createDatabaseClient("postgresql://test:test@127.0.0.1:5432/dummy_db")
    expect(client).toBeDefined()
    expect(typeof client.$connect).toBe("function")
    expect(typeof client.$disconnect).toBe("function")
  })

  it("throws clear error when getDatabaseUrl is called without DATABASE_URL in environment", () => {
    const originalUrl = process.env.DATABASE_URL
    try {
      delete process.env.DATABASE_URL
      expect(() => getDatabaseUrl()).toThrowError("DATABASE_URL is required to initialize database client")
    } finally {
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl
      } else {
        delete process.env.DATABASE_URL
      }
    }
  })

  it("throws clear error on property access via prisma proxy when DATABASE_URL is missing", () => {
    const originalUrl = process.env.DATABASE_URL
    try {
      delete process.env.DATABASE_URL
      expect(() => (prisma as unknown as Record<string, unknown>).user).toThrowError(
        "DATABASE_URL is required to initialize database client"
      )
    } finally {
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl
      } else {
        delete process.env.DATABASE_URL
      }
    }
  })

  it("reuses module-level client in production: mock factory called only once across multiple proxy accesses", () => {
    const originalEnv = process.env.NODE_ENV
    const originalUrl = process.env.DATABASE_URL

    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production"
      process.env.DATABASE_URL = "postgresql://mock_prod:secret@localhost:5432/mock_prod_db"
      resetPrismaClientForTest()

      // Fake client object without real DB connection
      const mockClient = {
        user: { findMany: vi.fn() },
        contractor: { findUnique: vi.fn() },
        $connect: vi.fn(),
        $disconnect: vi.fn(),
      } as unknown as PrismaClient

      const mockFactory = vi.fn().mockReturnValue(mockClient)
      setClientFactoryForTest(mockFactory)

      // First property access through proxy
      const firstUser = (prisma as unknown as Record<string, unknown>).user
      expect(firstUser).toBeDefined()
      expect(mockFactory).toHaveBeenCalledTimes(1)

      // Second property access through proxy
      const secondContractor = (prisma as unknown as Record<string, unknown>).contractor
      expect(secondContractor).toBeDefined()
      expect(mockFactory).toHaveBeenCalledTimes(1)

      // Third access on same property
      const thirdUser = (prisma as unknown as Record<string, unknown>).user
      expect(thirdUser).toBeDefined()
      expect(mockFactory).toHaveBeenCalledTimes(1)
    } finally {
      resetPrismaClientForTest()
      if (originalEnv !== undefined) {
        (process.env as Record<string, string | undefined>).NODE_ENV = originalEnv
      } else {
        delete (process.env as Record<string, string | undefined>).NODE_ENV
      }
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl
      } else {
        delete process.env.DATABASE_URL
      }
    }
  })

  it("configures prisma.config.ts datasource.url from DATABASE_URL and sets shadowDatabaseUrl only when SHADOW_DATABASE_URL is non-empty", async () => {
    const originalUrl = process.env.DATABASE_URL
    const originalShadow = process.env.SHADOW_DATABASE_URL
    const originalArgv = [...process.argv]

    try {
      process.argv = ["node", "prisma", "migrate"]

      process.env.DATABASE_URL = "postgresql://dev_u:p@127.0.0.1:5434/mekong_contractors_dev"
      delete process.env.SHADOW_DATABASE_URL
      vi.resetModules()
      const withoutShadow = (await import("../../prisma.config")).default
      expect(withoutShadow.datasource?.url).toBe(
        "postgresql://dev_u:p@127.0.0.1:5434/mekong_contractors_dev"
      )
      expect(withoutShadow.datasource).not.toHaveProperty("shadowDatabaseUrl")

      process.env.SHADOW_DATABASE_URL = "   "
      vi.resetModules()
      const blankShadow = (await import("../../prisma.config")).default
      expect(blankShadow.datasource).not.toHaveProperty("shadowDatabaseUrl")

      process.env.SHADOW_DATABASE_URL =
        "postgresql://shadow_u:p@127.0.0.1:5434/mekong_contractors_shadow"
      vi.resetModules()
      const withShadow = (await import("../../prisma.config")).default
      expect(withShadow.datasource?.url).toBe(
        "postgresql://dev_u:p@127.0.0.1:5434/mekong_contractors_dev"
      )
      expect(withShadow.datasource?.shadowDatabaseUrl).toBe(
        "postgresql://shadow_u:p@127.0.0.1:5434/mekong_contractors_shadow"
      )

      delete process.env.DATABASE_URL
      delete process.env.SHADOW_DATABASE_URL
      process.argv = ["node", "prisma", "generate"]
      vi.resetModules()
      const forGenerate = (await import("../../prisma.config")).default
      expect(forGenerate.datasource?.url).toBe("")
      expect(forGenerate.datasource).not.toHaveProperty("shadowDatabaseUrl")
    } finally {
      process.argv = originalArgv
      if (originalUrl !== undefined) {
        process.env.DATABASE_URL = originalUrl
      } else {
        delete process.env.DATABASE_URL
      }
      if (originalShadow !== undefined) {
        process.env.SHADOW_DATABASE_URL = originalShadow
      } else {
        delete process.env.SHADOW_DATABASE_URL
      }
    }
  })
})
