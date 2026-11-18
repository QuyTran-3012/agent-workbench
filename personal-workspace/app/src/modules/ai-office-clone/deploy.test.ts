import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/server/db", () => ({ prisma: {} }))
const audit = vi.hoisted(() => vi.fn())
vi.mock("./audit", () => ({ recordAuditLog: audit }))
vi.mock("./events", () => ({ recordEvent: vi.fn() }))

import {
  ReleaseDigestMismatchError,
  approveProductionService,
  approveReleaseService,
  configDigestOf,
  createReleaseService,
  releaseDigest,
  reapStaleDeployments,
  rollbackReleaseService,
  runDeployment,
  type DeployConfig,
} from "./deploy"
import type { DeployCommandRunner } from "./process"

const SHA = "a".repeat(40)
const ALLOW = ["/bin/deploy"]
const cfg = (): DeployConfig => ({
  staging: { argv: ["/bin/deploy", "staging"], cwd: "/tmp" },
  production: { argv: ["/bin/deploy", "prod"], cwd: "/tmp" },
  rollback: { argv: ["/bin/deploy", "rb"], cwd: "/tmp" },
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>

function makeDb(deployConfig: unknown = cfg(), taskState = "COMPLETED") {
  const task: Row = { id: "t1", projectId: "p1", state: taskState, project: { id: "p1", deployConfig } }
  const releases: Row[] = []
  const deployments: Row[] = []
  const approvals: Row[] = []
  const events: Row[] = [{ taskId: "t1", type: "task.pushed", payload: { sha: SHA } }]
  const match = (r: Row, where: Row) =>
    Object.entries(where).every(([k, v]) =>
      v && typeof v === "object" && "lt" in v ? r[k] < v.lt : v && typeof v === "object" && "in" in v ? v.in.includes(r[k]) : r[k] === v
    )
  const apply = (r: Row, data: Row) => {
    for (const [k, v] of Object.entries(data)) r[k] = v && typeof v === "object" && "increment" in v ? r[k] + v.increment : v
  }
  const db: Row = {
    aiOfficeCloneTask: { findUnique: async () => task },
    aiOfficeCloneEvent: { findFirst: async ({ where }: Row) => [...events].reverse().find((e) => match(e, where)) ?? null },
    aiOfficeCloneApproval: {
      findFirst: async ({ where }: Row) => [...approvals].reverse().find((a) => match(a, where)) ?? null,
      create: async ({ data }: Row) => {
        const a = { id: `ap${approvals.length}`, ...data }
        approvals.push(a)
        return a
      },
    },
    aiOfficeCloneRelease: {
      findUnique: async ({ where }: Row) => {
        const r = releases.find((x) => match(x, where))
        return r ? { ...r, task } : null
      },
      create: async ({ data }: Row) => {
        const r = { id: `r${releases.length + 1}`, version: 1, ...data }
        releases.push(r)
        return r
      },
      updateMany: async ({ where, data }: Row) => {
        const rs = releases.filter((r) => match(r, where))
        rs.forEach((r) => apply(r, data))
        return { count: rs.length }
      },
    },
    aiOfficeCloneDeployment: {
      findFirst: async ({ where }: Row) => [...deployments].reverse().find((d) => match(d, where)) ?? null,
      findMany: async ({ where }: Row) =>
        deployments
          .filter((d) => match(d, where))
          .map((d) => ({ ...d, release: { ...releases.find((r) => r.id === d.releaseId), task } })),
      create: async ({ data }: Row) => {
        const d = { id: `d${deployments.length + 1}`, startedAt: new Date(), ...data }
        deployments.push(d)
        return d
      },
      update: async ({ where, data }: Row) => {
        const d = deployments.find((x) => x.id === where.id)!
        apply(d, data)
        return d
      },
      updateMany: async ({ where, data }: Row) => {
        const ds = deployments.filter((d) => match(d, where))
        ds.forEach((d) => apply(d, data))
        return { count: ds.length }
      },
    },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
  }
  return { db: db as never, task, releases, deployments, approvals, events }
}

type M = ReturnType<typeof makeDb>

let root: string
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-deploy-"))
  audit.mockClear()
})
afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

const ok = { exitCode: 0, stdout: "done", stderr: "", durationMs: 1, timedOut: false }
const mkRunner = (res: Partial<typeof ok> = {}) => vi.fn<DeployCommandRunner>(async () => ({ ...ok, ...res }))
const opts = () => ({ allowlist: ALLOW, artifactsRoot: root, headOf: async () => null })

const release = (m: M, target: "staging" | "production" = "staging", key = "k1") =>
  createReleaseService({ taskId: "t1", target, actorId: "u1", idempotencyKey: key }, m.db)
const digestOf = (m: M, r: { sha: string; target: string }) =>
  releaseDigest(r.sha, r.target, configDigestOf(m.task.project.deployConfig))
const approve = (m: M, r: Row) =>
  approveReleaseService({ releaseId: r.id, digest: digestOf(m, r as never), actorId: "u1", channel: "web" }, m.db)

describe("createReleaseService", () => {
  it("is idempotent and requires a COMPLETED task", async () => {
    const m = makeDb()
    const a = await release(m)
    const b = await release(m)
    expect(b.id).toBe(a.id)
    expect(m.releases).toHaveLength(1)
    expect(a).toMatchObject({ sha: SHA, state: "WAITING_DEPLOY_APPROVAL" })
    await expect(release(makeDb(cfg(), "RUNNING"))).rejects.toThrow(/COMPLETED/)
  })
  it("refuses when the target command is not configured", async () => {
    await expect(release(makeDb({}))).rejects.toThrow(/not configured/)
  })
  it("takes the sha from the latest task.pushed event and refuses with NOT_PUSHED without one", async () => {
    const m = makeDb()
    m.events.push({ taskId: "t1", type: "task.pushed", payload: { sha: "B".repeat(40) } })
    expect((await release(m)).sha).toBe("b".repeat(40))
    const none = makeDb()
    none.events.length = 0
    await expect(release(none)).rejects.toMatchObject({ name: "NOT_PUSHED" })
  })
  it("rejects an idempotency key reused for another target", async () => {
    const m = makeDb()
    await release(m, "staging", "same")
    await expect(release(m, "production", "same")).rejects.toThrow(/Idempotency key/)
  })
  it("requires absolute cwd in the deploy config", () => {
    expect(configDigestOf({ staging: { argv: ["/bin/deploy"], cwd: "rel/dir" } })).toBe(configDigestOf({}))
  })
})

describe("runDeployment", () => {
  it("production without production approval returns not_approved and runner is not called", async () => {
    const m = makeDb()
    const r = await release(m, "production")
    await approve(m, r)
    const runner = mkRunner()
    expect(await runDeployment(m.db, r.id, runner, opts())).toBe("not_approved")
    expect(runner).not.toHaveBeenCalled()
    await approveProductionService({ releaseId: r.id, digest: digestOf(m, r as never), actorId: "u1", channel: "web" }, m.db)
    expect(await runDeployment(m.db, r.id, runner, opts())).toBe("deployed")
    expect(runner).toHaveBeenCalledOnce()
  })

  it("approveProductionService only accepts production releases", async () => {
    const m = makeDb()
    const r = await release(m, "staging")
    await expect(
      approveProductionService({ releaseId: r.id, digest: digestOf(m, r as never), actorId: "u1", channel: "web" }, m.db)
    ).rejects.toThrow(/production/)
  })

  it("a changed deploy config invalidates an existing approval", async () => {
    const m = makeDb()
    const r = await release(m)
    const stale = digestOf(m, r as never)
    await approve(m, r)
    m.task.project.deployConfig = { ...cfg(), staging: { argv: ["/bin/deploy", "other"], cwd: "/tmp" } }
    const runner = mkRunner()
    expect(await runDeployment(m.db, r.id, runner, opts())).toBe("not_approved")
    await expect(
      approveReleaseService({ releaseId: r.id, digest: stale, actorId: "u1", channel: "web" }, m.db)
    ).rejects.toThrow(ReleaseDigestMismatchError)
    expect(runner).not.toHaveBeenCalled()
  })

  it("a newer push with another sha invalidates the release (approve 409, run not_approved)", async () => {
    const m = makeDb()
    const r = await release(m)
    await approve(m, r)
    m.events.push({ taskId: "t1", type: "task.pushed", payload: { sha: "c".repeat(40) } })
    const runner = mkRunner()
    expect(await runDeployment(m.db, r.id, runner, opts())).toBe("not_approved")
    await expect(approve(m, r)).rejects.toThrow(ReleaseDigestMismatchError)
    expect(runner).not.toHaveBeenCalled()
  })

  it("passes AOC_RELEASE_SHA/TARGET to the command and refuses a checkout on another HEAD", async () => {
    const m = makeDb()
    const r = await release(m)
    await approve(m, r)
    const runner = mkRunner()
    expect(await runDeployment(m.db, r.id, runner, { ...opts(), headOf: async () => SHA })).toBe("deployed")
    expect(runner.mock.calls[0][1].env).toEqual({ AOC_RELEASE_SHA: SHA, AOC_RELEASE_TARGET: "staging" })

    const m2 = makeDb()
    const r2 = await release(m2)
    await approve(m2, r2)
    const runner2 = mkRunner()
    expect(await runDeployment(m2.db, r2.id, runner2, { ...opts(), headOf: async () => "d".repeat(40) })).toBe("failed")
    expect(runner2).not.toHaveBeenCalled()
    expect(m2.deployments[0].result).toBe("failed")
  })

  it("a late runner result does not overwrite the reaper's unknown", async () => {
    const m = makeDb()
    const r = await release(m)
    await approve(m, r)
    const runner = vi.fn<DeployCommandRunner>(async () => {
      m.deployments[0].result = "unknown" // reaper got there first
      m.releases[0].state = "FAILED"
      return { ...ok }
    })
    expect(await runDeployment(m.db, r.id, runner, opts())).toBe("failed")
    expect(m.deployments[0].result).toBe("unknown")
    expect(m.releases[0].state).toBe("FAILED")
  })

  it("rejects an approval digest computed for another sha", async () => {
    const m = makeDb()
    const r = await release(m)
    const wrong = releaseDigest("b".repeat(40), "staging", configDigestOf(cfg()))
    await expect(
      approveReleaseService({ releaseId: r.id, digest: wrong, actorId: "u1", channel: "web" }, m.db)
    ).rejects.toThrow(ReleaseDigestMismatchError)
  })

  it("concurrent runDeployment invokes runner once", async () => {
    const m = makeDb()
    const r = await release(m)
    await approve(m, r)
    const runner = mkRunner()
    const out = await Promise.all([runDeployment(m.db, r.id, runner, opts()), runDeployment(m.db, r.id, runner, opts())])
    expect(runner).toHaveBeenCalledOnce()
    expect([...out].sort()).toEqual(["already_deployed", "deployed"])
    expect(m.deployments).toHaveLength(1)
  })

  it("DEPLOYED release is a no-op on retry", async () => {
    const m = makeDb()
    const r = await release(m)
    await approve(m, r)
    const runner = mkRunner()
    await runDeployment(m.db, r.id, runner, opts())
    expect(await runDeployment(m.db, r.id, runner, opts())).toBe("already_deployed")
    expect(runner).toHaveBeenCalledOnce()
    expect(fs.existsSync(m.deployments[0].reportPath)).toBe(true)
  })

  it("a failing command marks the release FAILED and redacts secrets in the report", async () => {
    const m = makeDb()
    const r = await release(m)
    await approve(m, r)
    const runner = mkRunner({ exitCode: 2, stderr: "token=abc123secret boom" })
    expect(await runDeployment(m.db, r.id, runner, opts())).toBe("failed")
    expect(m.releases[0].state).toBe("FAILED")
    const report = fs.readFileSync(m.deployments[0].reportPath, "utf8")
    expect(report).toContain("boom")
    expect(report).not.toContain("abc123secret")
  })

  it("fails closed when the deploy binary is not allowlisted (default allowlist is empty)", async () => {
    const m = makeDb()
    const r = await release(m)
    await approve(m, r)
    const runner = mkRunner()
    expect(await runDeployment(m.db, r.id, runner, { artifactsRoot: root })).toBe("failed")
    expect(runner).not.toHaveBeenCalled()
    expect(m.releases[0].state).toBe("FAILED")
  })

  it("unknown crash result is never retried automatically", async () => {
    const m = makeDb()
    const r = await release(m)
    await approve(m, r)
    // simulate a worker that died mid-deploy
    m.releases[0].state = "DEPLOYING"
    m.deployments.push({ id: "d1", releaseId: r.id, attempt: 1, result: "running", startedAt: new Date(Date.now() - 3_600_000) })
    expect(await reapStaleDeployments(m.db, { timeoutMs: 60_000 })).toEqual(["d1"])
    expect(m.deployments[0].result).toBe("unknown")
    expect(m.releases[0].state).toBe("FAILED")
    const runner = mkRunner()
    expect(await runDeployment(m.db, r.id, runner, opts())).toBe("not_approved")
    expect(await reapStaleDeployments(m.db, { timeoutMs: 60_000 })).toEqual([])
    expect(runner).not.toHaveBeenCalled()
  })
})

describe("rollbackReleaseService", () => {
  it("rollback writes a report and audit entry", async () => {
    const m = makeDb()
    const r = await release(m)
    await approve(m, r)
    await runDeployment(m.db, r.id, mkRunner(), opts())
    const runner = mkRunner()
    const out = await rollbackReleaseService({ releaseId: r.id, actorId: "admin", runner }, opts(), m.db)
    expect(out.state).toBe("ROLLED_BACK")
    expect(fs.readFileSync(out.reportPath!, "utf8")).toContain("Rollback report")
    expect(audit).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: "release.rollback", actor: "admin" }))
    expect(runner.mock.calls[0][0]).toEqual(["/bin/deploy", "rb"])
    expect(runner.mock.calls[0][1].env).toMatchObject({ AOC_RELEASE_SHA: SHA })
    expect(m.deployments[1]).toMatchObject({ kind: "rollback", result: "succeeded", rollbackRef: SHA })
  })

  it("reaper marks a crashed rollback unknown and the release FAILED, without retry", async () => {
    const m = makeDb()
    const r = await release(m)
    await approve(m, r)
    await runDeployment(m.db, r.id, mkRunner(), opts())
    m.releases[0].state = "ROLLING_BACK"
    m.deployments.push({ id: "d9", releaseId: r.id, attempt: 2, kind: "rollback", result: "running", startedAt: new Date(Date.now() - 3_600_000) })
    expect(await reapStaleDeployments(m.db, { timeoutMs: 60_000 })).toEqual(["d9"])
    expect(m.deployments[1].result).toBe("unknown")
    expect(m.releases[0].state).toBe("FAILED")
    expect(await reapStaleDeployments(m.db, { timeoutMs: 60_000 })).toEqual([])
  })

  it("rejects rollback from a state that cannot roll back", async () => {
    const m = makeDb()
    const r = await release(m)
    await expect(rollbackReleaseService({ releaseId: r.id, actorId: "a", runner: mkRunner() }, opts(), m.db)).rejects.toThrow(
      /transition/
    )
  })
})
