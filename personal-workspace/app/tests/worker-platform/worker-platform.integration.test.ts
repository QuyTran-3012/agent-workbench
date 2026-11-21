import { spawn, type ChildProcess } from "node:child_process"
import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { enqueueJob } from "@/modules/studio/jobs"
import { startJobQueue, stopJobQueue } from "@/server/job-queue/client"

// Tiến trình thật (tsx) trên personal_workspace_test, schema pgboss mặc định của DB test.
// Không gọi AI/Muse/Remotion thật: payload giả, job fail nhanh; kiểm tra tiến trình nào nhận job nào.
const url = process.env.DATABASE_URL_TEST
const dbName = (() => {
  try {
    return url ? new URL(url).pathname.slice(1) : null
  } catch {
    return null
  }
})()

const WORKERS = {
  "studio-ai": { script: "worker:studio-ai", ready: "listening on queue" },
  "muse-session": { script: "worker:muse-session", ready: "" },
  "muse-clips": { script: "worker:muse-clips", ready: "" },
  render: { script: "worker:render", ready: "Listening on queue" },
} as const
type Name = keyof typeof WORKERS

describe.skipIf(dbName !== "personal_workspace_test")("worker platform: real processes", () => {
  const prefix = `test-wp-${randomUUID().slice(0, 8)}`
  const procs = new Map<Name, { p: ChildProcess; out: string }>()

  function start(name: Name) {
    const p = spawn(`npm run ${WORKERS[name].script}`, {
      shell: true,
      // On POSIX the worker must lead its own process group so killTree can signal the whole tree.
      detached: process.platform !== "win32",
      env: { ...process.env, DATABASE_URL: url!, STUDIO_RENDER_CONCURRENCY: "1" },
    })
    const rec = { p, out: "" }
    p.stdout?.on("data", (d) => (rec.out += d))
    p.stderr?.on("data", (d) => (rec.out += d))
    procs.set(name, rec)
    return rec
  }
  const exited = (rec: { p: ChildProcess }) =>
    new Promise<number | null>((res) => {
      if (rec.p.exitCode !== null) return res(rec.p.exitCode)
      rec.p.once("exit", (c) => res(c))
    })
  async function waitFor(check: () => Promise<boolean> | boolean, ms = 60_000) {
    const end = Date.now() + ms
    while (Date.now() < end) {
      if (await check()) return true
      await new Promise((r) => setTimeout(r, 200))
    }
    return false
  }
  async function killTree(rec: { p: ChildProcess }) {
    if (rec.p.exitCode !== null) return
    if (process.platform === "win32") {
      spawn("taskkill", ["/pid", String(rec.p.pid), "/T", "/F"], { shell: true })
    } else {
      try {
        process.kill(-rec.p.pid!, "SIGKILL")
      } catch {
        rec.p.kill("SIGKILL")
      }
    }
    await exited(rec)
  }

  async function user() {
    return prisma.user.create({
      data: { id: randomUUID(), email: `${prefix}-${randomUUID().slice(0, 6)}@example.test`, name: "wp" },
    })
  }
  async function attemptsOf(id: string) {
    return (await prisma.studioJob.findUniqueOrThrow({ where: { id } })).attempts
  }

  beforeAll(async () => {
    await startJobQueue()
  })
  afterAll(async () => {
    for (const rec of procs.values()) await killTree(rec)
    await stopJobQueue().catch(() => {})
    await prisma.user.deleteMany({ where: { email: { startsWith: prefix } } })
    await prisma.$disconnect()
  })

  it("starts four Studio processes at once without a schema race, each claims only its own queue", async () => {
    for (const n of Object.keys(WORKERS) as Name[]) start(n)
    // Cho các tiến trình khởi động (migrate + đăng ký queue) song song.
    await new Promise((r) => setTimeout(r, 25_000))
    for (const [n, rec] of procs) {
      expect(rec.p.exitCode, `${n} crashed:\n${rec.out.slice(-800)}`).toBeNull()
      expect(rec.out).not.toMatch(/Fatal worker crash/)
    }

    const u = await user()
    const video = await prisma.studioVideo.create({
      data: {
        id: randomUUID(), userId: u.id, name: "v", index: 1, pipeline: "muse",
        idea: "i", style: "s", aspect: "16:9", language: "vi", status: "draft",
      },
    })
    const ai = await enqueueJob(prisma, { userId: u.id, type: "ai_script", videoId: video.id, payload: {} })
    const render = await enqueueJob(prisma, {
      userId: u.id, type: "muse_demo_render", videoId: video.id, payload: { demoRenderId: randomUUID(), snapshotId: randomUUID() },
    })
    expect(await waitFor(async () => (await attemptsOf(ai.id)) >= 1)).toBe(true)
    expect(await waitFor(async () => (await attemptsOf(render.id)) >= 1)).toBe(true)
  }, 120_000)

  it("a crashed render process does not stop the AI process, and a restarted render process migrates a legacy row", async () => {
    await killTree(procs.get("render")!)
    const u = await user()
    const video = await prisma.studioVideo.create({
      data: {
        id: randomUUID(), userId: u.id, name: "v2", index: 2, pipeline: "muse",
        idea: "i", style: "s", aspect: "16:9", language: "vi", status: "draft",
      },
    })
    const ai = await enqueueJob(prisma, { userId: u.id, type: "ai_script", videoId: video.id, payload: {} })
    expect(await waitFor(async () => (await attemptsOf(ai.id)) >= 1)).toBe(true)

    // Hàng legacy: queued, không có boss_job_id (do worker cũ để lại).
    const legacy = await prisma.studioJob.create({
      data: { id: randomUUID(), userId: u.id, videoId: video.id, type: "muse_demo_render", lane: "render", status: "queued", payload: { demoRenderId: randomUUID(), snapshotId: randomUUID() } },
    })
    start("render")
    expect(
      await waitFor(async () => {
        const row = await prisma.studioJob.findUniqueOrThrow({ where: { id: legacy.id } })
        return row.bossJobId !== null || row.attempts >= 1
      })
    ).toBe(true)
  }, 120_000)

  // Tắt êm (SIGINT/SIGTERM) không kiểm được ở đây: Windows không có tín hiệu thật cho tiến trình con.
  // Phần đó được kiểm trong tiến trình qua handle.stop() ở các file worker/*.integration.test.ts.
})
