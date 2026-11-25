import { describe, expect, it } from "vitest"
import { Prisma } from "@/generated/prisma/client"
import { createDatabaseClient, getDatabaseUrl, prisma } from "@/server/db"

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
})
