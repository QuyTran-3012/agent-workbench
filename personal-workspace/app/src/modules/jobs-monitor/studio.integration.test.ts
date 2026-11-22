import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { studioAdapter } from "./studio"

const enabled = Boolean(process.env.DATABASE_URL_TEST)

describe.skipIf(!enabled)("studio adapter - integration tests", () => {
  const testUserId = randomUUID()
  const testEmail = `jm-test-${randomUUID()}@example.test`
  const testBossJobId = randomUUID()
  const testJobIds: string[] = []

  let pgbossTableExists = false

  beforeAll(async () => {
    // Create test user for foreign key constraint
    await prisma.user.create({
      data: {
        id: testUserId,
        email: testEmail,
        name: "JM Integration Test User",
      },
    })

    // Check if pgboss.job table exists in the test database
    try {
      const res = await prisma.$queryRaw<Array<{ exists: boolean }>>`
        SELECT EXISTS (
          SELECT 1 FROM information_schema.tables 
          WHERE table_schema = 'pgboss' AND table_name = 'job'
        ) AS exists
      `
      pgbossTableExists = Boolean(res[0]?.exists)
    } catch {
      pgbossTableExists = false
    }
  })

  afterAll(async () => {
    // Clean up created studio_jobs
    if (testJobIds.length > 0) {
      await prisma.studioJob
        .deleteMany({
          where: { id: { in: testJobIds } },
        })
        .catch(() => {})
    }

    // Clean up pgboss.job if inserted
    if (pgbossTableExists) {
      await prisma
        .$executeRaw`
          DELETE FROM pgboss.job WHERE id = ${testBossJobId}::uuid
        `
        .catch(() => {})
    }

    // Clean up test user
    await prisma.user
      .delete({
        where: { id: testUserId },
      })
      .catch(() => {})

    await prisma.$disconnect().catch(() => {})
  })

  it("lists studio jobs and detects queue-mismatch in running view", async () => {
    const runningJobId = `jm-test-${randomUUID()}`
    const failedJobId = `jm-test-${randomUUID()}`
    testJobIds.push(runningJobId, failedJobId)

    // Insert a normal running studio job
    await prisma.studioJob.create({
      data: {
        id: runningJobId,
        userId: testUserId,
        type: "ai_script",
        lane: "studio-ai",
        status: "running",
        startedAt: new Date(),
        heartbeatAt: new Date(),
      },
    })

    if (pgbossTableExists) {
      // Insert pgboss.job with state 'active'
      await prisma.$executeRaw`
        INSERT INTO pgboss.job (id, name, state, data)
        VALUES (${testBossJobId}::uuid, 'studio-ai', 'active', '{}'::jsonb)
      `

      // Insert a failed studio job referencing the active pgboss job
      await prisma.studioJob.create({
        data: {
          id: failedJobId,
          userId: testUserId,
          type: "ai_script",
          lane: "studio-ai",
          status: "failed",
          bossJobId: testBossJobId,
          startedAt: new Date(Date.now() - 60_000),
          finishedAt: new Date(),
        },
      })
    }

    const rows = await studioAdapter.list(
      {
        view: "running",
        source: "studio",
        type: null,
        status: null,
        from: null,
        to: null,
        limit: 50,
        after: null,
      },
      new Date(),
    )

    const runningRow = rows.find((r) => r.id === runningJobId)
    expect(runningRow).toBeDefined()
    expect(runningRow?.status).toBe("running")

    if (pgbossTableExists) {
      const mismatchRow = rows.find((r) => r.id === failedJobId)
      expect(mismatchRow).toBeDefined()
      expect(mismatchRow?.status).toBe("failed")
      expect(mismatchRow?.stale).toBe("queue-mismatch")
    }
  })
})
