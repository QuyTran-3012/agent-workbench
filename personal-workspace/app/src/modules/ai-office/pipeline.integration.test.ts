import { describe, expect, it } from "vitest"
import { prisma } from "@/server/db"

const hasTestDb = Boolean(process.env.DATABASE_URL_TEST)

// shortcut: only checks the schema the pipeline relies on; the full fake chain on a real DB is not seeded yet.
describe.skipIf(!hasTestDb)("pipeline integration (personal_workspace_test)", () => {
  it("has the tables the pipeline writes to", async () => {
    const rows = await prisma.$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = current_schema()
        AND table_name IN ('ai_office_agent_runs','ai_office_handoffs','ai_office_artifacts','ai_office_tasks')`
    expect(rows).toHaveLength(4)
  })
})
