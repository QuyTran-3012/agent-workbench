import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mock = vi.hoisted(() => ({
  creates: vi.fn(),
  schema: {
    ModelName: { User: "User", TaskApiToken: "TaskApiToken" },
    UserScalarFieldEnum: { id: "id" },
    TaskApiTokenScalarFieldEnum: { id: "id" } as Record<string, string>,
  },
}))
vi.mock("@prisma/adapter-pg", () => ({ PrismaPg: class {} }))
vi.mock("@/generated/prisma/client", () => ({
  Prisma: mock.schema,
  PrismaClient: class {
    taskApiToken = { findMany: vi.fn() }
    constructor() {
      mock.creates()
    }
  },
}))

const cache = globalThis as unknown as {
  prisma?: unknown
  prismaCacheKey?: string
}
const original = { prisma: cache.prisma, key: cache.prismaCacheKey }

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv("NODE_ENV", "development")
  vi.stubEnv("DATABASE_URL", "postgresql://fixture:fixture@localhost/test")
  delete cache.prisma
  delete cache.prismaCacheKey
  delete mock.schema.TaskApiTokenScalarFieldEnum.agent
  mock.creates.mockClear()
})
afterEach(() => {
  cache.prisma = original.prisma
  cache.prismaCacheKey = original.key
  vi.unstubAllEnvs()
})

describe("Prisma cache during hot reload", () => {
  it("replaces the old global instance missing token delegates", async () => {
    cache.prisma = { user: {} }
    const { prisma } = await import("./db")
    expect(prisma.taskApiToken.findMany).toBeTypeOf("function")
    expect(mock.creates).toHaveBeenCalledOnce()
  })
  it("reuses the pool on ordinary reloads with the same model shape", async () => {
    const first = (await import("./db")).prisma
    vi.resetModules()
    expect((await import("./db")).prisma).toBe(first)
    expect(mock.creates).toHaveBeenCalledOnce()
  })
  it("refreshes after generated fields change", async () => {
    const first = (await import("./db")).prisma
    mock.schema.TaskApiTokenScalarFieldEnum.agent = "agent"
    vi.resetModules()
    expect((await import("./db")).prisma).not.toBe(first)
    expect(mock.creates).toHaveBeenCalledTimes(2)
  })
  it("does not reuse a client for a different database", async () => {
    const first = (await import("./db")).prisma
    vi.stubEnv(
      "DATABASE_URL",
      "postgresql://fixture:fixture@localhost/another_test"
    )
    vi.resetModules()
    expect((await import("./db")).prisma).not.toBe(first)
  })
})
