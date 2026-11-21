import { randomUUID } from "node:crypto"
import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import {
  ALL_WORKERS_ID,
  OPS_AGENT_ID,
  SERVICES,
} from "./registry"
import {
  AGENT_STALE_MS,
  OpsBusyError,
  OpsValidationError,
  claimNextCommand,
  cleanupOldCommands,
  createCommand,
  expireStaleCommands,
  finishCommand,
  getCommand,
  getRuntimeSnapshot,
  touchAgentHeartbeat,
  truncateOutput,
  upsertStatuses,
} from "./repository"

describe("runtime-ops repository - unit tests", () => {
  describe("truncateOutput", () => {
    it("returns original string when byte length is within maxBytes", () => {
      const short = "hello world"
      expect(truncateOutput(short, 100)).toBe(short)
      expect(truncateOutput(short, 11)).toBe(short)
    })

    it("truncates ASCII string and prefixes [...truncated]", () => {
      const text = "0123456789abcdefghij" // 20 bytes
      const truncated = truncateOutput(text, 10)
      expect(truncated).toBe("[...truncated]\nabcdefghij")
    })

    it("handles multi-byte UTF-8 cleanly without splitting codepoints", () => {
      // "Xin chào thế giới!"
      // 'ế' is 3 bytes (0xE1 0xBA 0xBF)
      const text = "Xin chào thế giới!"
      // Slice in the middle of a 3-byte character
      const truncated = truncateOutput(text, 10)
      expect(truncated.startsWith("[...truncated]\n")).toBe(true)
      // Must not throw or produce invalid replacement characters
      const tail = truncated.replace("[...truncated]\n", "")
      expect(Buffer.from(tail, "utf8").byteLength).toBeLessThanOrEqual(10)
      expect(text.endsWith(tail)).toBe(true)
    })
  })

  it("exports AGENT_STALE_MS constant", () => {
    expect(AGENT_STALE_MS).toBe(15_000)
  })
})

describe.skipIf(!process.env.DATABASE_URL_TEST)("runtime-ops repository - integration tests", () => {
  const testRunId = `test-${randomUUID()}`

  afterAll(async () => {
    // Clean up only rows created by this test run
    await prisma.opsCommand.deleteMany({
      where: { requestedBy: testRunId },
    })

    // Clean up any test service status rows
    await prisma.opsServiceStatus.deleteMany({
      where: {
        serviceId: {
          in: [...SERVICES.map((s) => s.id), OPS_AGENT_ID],
        },
      },
    })
  })

  it("validates disallowed actions or invalid lines on create", async () => {
    await expect(
      createCommand({
        serviceId: "db",
        action: "restart",
        requestedBy: testRunId,
      })
    ).rejects.toThrow(OpsValidationError)

    await expect(
      createCommand({
        serviceId: "db",
        action: "logs",
        lines: 350,
        requestedBy: testRunId,
      })
    ).rejects.toThrow(OpsValidationError)
  })

  it("creates command, handles busy 409 case, and allows logs while busy", async () => {
    // Create first restart command on web
    const cmd1 = await createCommand({
      serviceId: "web",
      action: "restart",
      requestedBy: testRunId,
    })
    expect(cmd1.status).toBe("queued")
    expect(cmd1.serviceId).toBe("web")

    // Attempting a second restart command on web should fail with OpsBusyError
    await expect(
      createCommand({
        serviceId: "web",
        action: "restart",
        requestedBy: testRunId,
      })
    ).rejects.toThrow(OpsBusyError)

    // Logs command is allowed even while restart is queued
    const logsCmd = await createCommand({
      serviceId: "web",
      action: "logs",
      lines: 500,
      requestedBy: testRunId,
    })
    expect(logsCmd.status).toBe("queued")
    expect(logsCmd.action).toBe("logs")
    expect(logsCmd.lines).toBe(500)
  })

  it("claims the oldest queued command and marks it running with FOR UPDATE SKIP LOCKED", async () => {
    const claimed1 = await claimNextCommand()
    expect(claimed1).not.toBeNull()
    expect(claimed1?.status).toBe("running")
    expect(claimed1?.startedAt).not.toBeNull()

    const claimed2 = await claimNextCommand()
    expect(claimed2).not.toBeNull()
    expect(claimed2?.id).not.toBe(claimed1?.id)
  })

  it("finishes command with token redaction and succeeded status", async () => {
    const cmd = await createCommand({
      serviceId: "worker-render",
      action: "restart",
      requestedBy: testRunId,
    })

    const fakeTokenOutput =
      "Output with api key sk-ant-api03-12345678901234567890 and normal log lines"
    const finished = await finishCommand(cmd.id, {
      ok: true,
      output: fakeTokenOutput,
    })

    expect(finished.status).toBe("succeeded")
    expect(finished.finishedAt).not.toBeNull()
    expect(finished.output).toContain("sk-***REDACTED***")
    expect(finished.output).not.toContain("sk-ant-api03-12345678901234567890")

    const fetched = await getCommand(cmd.id)
    expect(fetched?.status).toBe("succeeded")
  })

  it("expires stale commands older than 60s", async () => {
    const oldDate = new Date(Date.now() - 70_000)
    const oldCmd = await prisma.opsCommand.create({
      data: {
        serviceId: "worker-prompts",
        action: "restart",
        requestedBy: testRunId,
        requestedAt: oldDate,
        status: "queued",
      },
    })

    const expiredCount = await expireStaleCommands(new Date())
    expect(expiredCount).toBeGreaterThanOrEqual(1)

    const updated = await getCommand(oldCmd.id)
    expect(updated?.status).toBe("expired")
    expect(updated?.error).toBe("agent did not pick up the command")
  })

  it("cleans up old finished commands according to age retention", async () => {
    const now = new Date()
    const twoHoursAgo = new Date(now.getTime() - 2 * 3600_000)

    const oldLogsCmd = await prisma.opsCommand.create({
      data: {
        serviceId: "db",
        action: "logs",
        status: "succeeded",
        requestedBy: testRunId,
        finishedAt: twoHoursAgo,
      },
    })

    const deletedCount = await cleanupOldCommands(now)
    expect(deletedCount).toBeGreaterThanOrEqual(1)

    const fetched = await getCommand(oldLogsCmd.id)
    expect(fetched).toBeNull()
  })

  it("updates snapshots, detects stale agent vs fresh heartbeat", async () => {
    const now = new Date()

    // Without heartbeat, agent is stale
    const snap1 = await getRuntimeSnapshot(now)
    expect(snap1.agent.stale).toBe(true)

    // Touch heartbeat
    await touchAgentHeartbeat(now)
    const snap2 = await getRuntimeSnapshot(now)
    expect(snap2.agent.stale).toBe(false)
    expect(snap2.agent.lastSeenAt).toBe(now.toISOString())

    // Upsert statuses
    await upsertStatuses(
      new Map([
        [
          "web",
          {
            state: "running",
            detail: null,
            startedAt: now,
            restartCount: 1,
            exitCode: 0,
          },
        ],
      ]),
      now
    )

    const snap3 = await getRuntimeSnapshot(now)
    const webStatus = snap3.services.find((s) => s.def.id === "web")?.status
    expect(webStatus?.state).toBe("running")
    expect(webStatus?.restartCount).toBe(1)
  })

  it("blocks worker and ai-office commands while all-workers is pending", async () => {
    const pendingAll = await prisma.opsCommand.create({
      data: {
        serviceId: ALL_WORKERS_ID,
        action: "restart",
        status: "queued",
        requestedBy: testRunId,
      },
    })

    await expect(
      createCommand({ serviceId: "worker-render", action: "restart", requestedBy: testRunId })
    ).rejects.toThrow(OpsBusyError)
    await expect(
      createCommand({ serviceId: "ai-office", action: "stop", requestedBy: testRunId })
    ).rejects.toThrow(OpsBusyError)

    await prisma.opsCommand.update({
      where: { id: pendingAll.id },
      data: { status: "expired", finishedAt: new Date() },
    })
  })
})
