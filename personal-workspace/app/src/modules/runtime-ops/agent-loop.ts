import "server-only"

import { prisma } from "@/server/db"
import {
  ALL_WORKERS_ID,
  OPS_AGENT_ID,
  SERVICES,
  getService,
} from "./registry"
import {
  COMMAND_TIMEOUT_MS,
  buildCommand,
  buildDockerInspectCommand,
  buildDockerPsCommand,
  buildSystemdShowCommand,
} from "./commands"
import {
  buildStatusRows,
  parseContainerInspect,
  parseDockerInspect,
  parseSystemdShow,
  type StatusRow,
} from "./status"
import {
  cleanupOldCommands,
  claimNextCommand,
  expireStaleCommands,
  finishCommand,
  touchAgentHeartbeat,
  upsertStatuses,
  type OpsDatabaseClient,
} from "./repository"
import type { ExecFn } from "./exec"
import type { CommandView, OpsAction, ServiceState } from "./types"

export interface OpsAgentDeps {
  exec: ExecFn
  cwd: string
  env: Record<string, string>
  db?: OpsDatabaseClient
  now?: () => Date
  log?: (msg: string) => void
}

export interface OpsAgent {
  refreshStatus(): Promise<void>
  processNextCommand(): Promise<boolean>
  housekeeping(): Promise<void>
}

function combineOutput(stdout: string, stderr: string): string {
  if (!stdout) return stderr || ""
  if (!stderr) return stdout
  return stdout.endsWith("\n") ? `${stdout}${stderr}` : `${stdout}\n${stderr}`
}

export function createOpsAgent(deps: OpsAgentDeps): OpsAgent {
  const {
    exec,
    cwd,
    env,
    db = prisma,
    now = () => new Date(),
    log = (msg: string) => console.info(msg),
  } = deps

  let latestStatuses: Map<string, StatusRow> | null = null

  async function refreshStatus(): Promise<void> {
    try {
      const currentTime = now()
      const dockerMap = new Map<string, StatusRow>()
      const systemdMap = new Map<string, StatusRow>()

      // 1. Check Docker services
      try {
        const psSpec = buildDockerPsCommand()
        const psRes = await exec(psSpec, {
          cwd,
          env,
          timeoutMs: COMMAND_TIMEOUT_MS,
        })

        if (!psRes.ok) {
          log(`[ops-agent] docker ps failed (code ${psRes.code}): ${psRes.stderr}`)
          const firstLine =
            psRes.stderr
              .split(/\r?\n/)
              .map((s) => s.trim())
              .find((s) => s.length > 0) || "docker error"

          for (const def of SERVICES) {
            if (def.kind === "docker") {
              dockerMap.set(def.id, {
                state: "unknown",
                detail: firstLine,
                startedAt: null,
                restartCount: null,
                exitCode: null,
              })
            }
          }
        } else {
          const ids = psRes.stdout
            .split(/\s+/)
            .map((s) => s.trim())
            .filter(Boolean)

          if (ids.length > 0) {
            const inspectSpec = buildDockerInspectCommand(ids)
            const inspectRes = await exec(inspectSpec, {
              cwd,
              env,
              timeoutMs: COMMAND_TIMEOUT_MS,
            })

            if (inspectRes.ok) {
              const parsed = parseDockerInspect(inspectRes.stdout, currentTime)
              for (const [k, v] of parsed.entries()) {
                dockerMap.set(k, v)
              }
            } else {
              log(
                `[ops-agent] docker inspect failed (code ${inspectRes.code}): ${inspectRes.stderr}`
              )
              const firstLine =
                inspectRes.stderr
                  .split(/\r?\n/)
                  .map((s) => s.trim())
                  .find((s) => s.length > 0) || "docker inspect error"

              for (const def of SERVICES) {
                if (def.kind === "docker") {
                  dockerMap.set(def.id, {
                    state: "unknown",
                    detail: firstLine,
                    startedAt: null,
                    restartCount: null,
                    exitCode: null,
                  })
                }
              }
            }
          }
        }
      } catch (dockerErr) {
        log(`[ops-agent] docker check threw: ${dockerErr}`)
        const firstLine =
          String(dockerErr).split(/\r?\n/)[0]?.trim() || "docker error"

        for (const def of SERVICES) {
          if (def.kind === "docker") {
            dockerMap.set(def.id, {
              state: "unknown",
              detail: firstLine,
              startedAt: null,
              restartCount: null,
              exitCode: null,
            })
          }
        }
      }

      // 2. Check systemd services (except ops-agent)
      for (const def of SERVICES) {
        if (def.kind === "systemd" && def.id !== OPS_AGENT_ID) {
          try {
            const showSpec = buildSystemdShowCommand(def.unit)
            const showRes = await exec(showSpec, {
              cwd,
              env,
              timeoutMs: COMMAND_TIMEOUT_MS,
            })
            const row = parseSystemdShow(showRes.stdout)
            systemdMap.set(def.id, row)
          } catch (systemdErr) {
            log(`[ops-agent] systemd show for ${def.unit} failed: ${systemdErr}`)
            systemdMap.set(def.id, {
              state: "unknown",
              detail: "systemd error",
              startedAt: null,
              restartCount: null,
              exitCode: null,
            })
          }
        }
      }

      // 2b. Standalone containers (named, not part of the main compose file). A missing one makes `docker inspect`
      // exit non-zero but the others are still printed, so the output is parsed either way.
      const containerRows = new Map<string, StatusRow>()
      const containerNames = SERVICES.filter((d) => d.kind === "container").map((d) => d.unit)
      if (containerNames.length > 0) {
        try {
          const res = await exec(buildDockerInspectCommand(containerNames), { cwd, env, timeoutMs: COMMAND_TIMEOUT_MS })
          for (const [k, v] of parseContainerInspect(res.stdout, currentTime).entries()) containerRows.set(k, v)
        } catch (containerErr) {
          log(`[ops-agent] container inspect failed: ${containerErr}`)
        }
      }

      // 3. Build status rows
      const finalRows = buildStatusRows(dockerMap, systemdMap, containerRows)
      latestStatuses = finalRows

      // 4. Upsert statuses & touch heartbeat
      await upsertStatuses(finalRows, currentTime, db)
      await touchAgentHeartbeat(currentTime, db)
    } catch (err) {
      log(`[ops-agent] refreshStatus failed: ${err}`)
    }
  }

  async function processNextCommand(): Promise<boolean> {
    let cmd: CommandView | null = null
    try {
      cmd = await claimNextCommand(db)
    } catch (err) {
      log(`[ops-agent] claimNextCommand failed: ${err}`)
      return false
    }

    if (!cmd) {
      return false
    }

    try {
      // Defence in depth: validate getService and action
      if (cmd.serviceId === ALL_WORKERS_ID) {
        if (cmd.action !== "restart") {
          await finishCommand(
            cmd.id,
            { ok: false, output: "", error: "not allowed" },
            db
          )
          log(
            `[ops-agent] command ${cmd.id} (${cmd.serviceId} ${cmd.action}): failed (not allowed)`
          )
          return true
        }
      } else {
        const def = getService(cmd.serviceId)
        if (!def || !def.actions.includes(cmd.action as OpsAction)) {
          await finishCommand(
            cmd.id,
            { ok: false, output: "", error: "not allowed" },
            db
          )
          log(
            `[ops-agent] command ${cmd.id} (${cmd.serviceId} ${cmd.action}): failed (not allowed)`
          )
          return true
        }
      }

      // Handle all-workers restart
      if (cmd.serviceId === ALL_WORKERS_ID && cmd.action === "restart") {
        let statusMap: Map<string, { state: ServiceState }> | null = latestStatuses
        if (
          !statusMap &&
          db &&
          "opsServiceStatus" in db &&
          typeof (db as { opsServiceStatus?: { findMany?: () => Promise<Array<{ serviceId: string; state: string }>> } }).opsServiceStatus?.findMany === "function"
        ) {
          try {
            const rows = await (db as { opsServiceStatus: { findMany: () => Promise<Array<{ serviceId: string; state: string }>> } }).opsServiceStatus.findMany()
            if (rows && rows.length > 0) {
              statusMap = new Map(rows.map((r) => [r.serviceId, { state: r.state as ServiceState }]))
            }
          } catch {
            // fallback to refreshStatus below
          }
        }

        if (!statusMap) {
          await refreshStatus()
          statusMap = latestStatuses
        }

        // Restart worker group services whose state is running/starting/unhealthy in registry order, then ai-office
        const targetWorkerDefs = SERVICES.filter((s) => {
          if (s.group !== "worker") return false
          const st = statusMap?.get(s.id)?.state
          return st === "running" || st === "starting" || st === "unhealthy"
        })

        const aiOfficeDef = getService("ai-office")
        const targets = [...targetWorkerDefs]
        if (aiOfficeDef) {
          targets.push(aiOfficeDef)
        }

        const results: Array<{
          serviceId: string
          ok: boolean
          timedOut: boolean
          error: string | null
        }> = []
        const outputLines: string[] = []

        for (const target of targets) {
          const spec = buildCommand(target, "restart")
          const res = await exec(spec, {
            cwd,
            env,
            timeoutMs: COMMAND_TIMEOUT_MS,
          })

          if (res.timedOut) {
            results.push({
              serviceId: target.id,
              ok: false,
              timedOut: true,
              error: "timed out",
            })
            outputLines.push(`${target.id}: failed (timed out)`)
          } else if (!res.ok) {
            results.push({
              serviceId: target.id,
              ok: false,
              timedOut: false,
              error: res.stderr || "error",
            })
            outputLines.push(
              `${target.id}: failed (${res.stderr.trim() || `exit ${res.code}`})`
            )
          } else {
            results.push({
              serviceId: target.id,
              ok: true,
              timedOut: false,
              error: null,
            })
            outputLines.push(`${target.id}: ok`)
          }
        }

        const allOk = results.every((r) => r.ok)
        const hasTimedOut = results.some((r) => r.timedOut)
        const errorMsg = allOk
          ? null
          : hasTimedOut
            ? "timed out"
            : "one or more services failed to restart"

        await refreshStatus()

        await finishCommand(
          cmd.id,
          {
            ok: allOk,
            output: outputLines.join("\n"),
            error: errorMsg,
          },
          db
        )

        log(
          `[ops-agent] command ${cmd.id} (${cmd.serviceId} ${cmd.action}): ${allOk ? "succeeded" : "failed"}`
        )
        return true
      }

      // Normal single-service command
      const def = getService(cmd.serviceId)!
      const spec = buildCommand(def, cmd.action, cmd.lines ?? undefined)
      const res = await exec(spec, { cwd, env, timeoutMs: COMMAND_TIMEOUT_MS })

      const output = combineOutput(res.stdout, res.stderr)
      let ok = res.ok
      let error: string | null = null

      if (res.timedOut) {
        ok = false
        error = "timed out"
      } else if (!res.ok) {
        ok = false
        error =
          res.stderr.trim() ||
          (res.code !== null ? `exit code ${res.code}` : "command failed")
      }

      if (
        cmd.action === "restart" ||
        cmd.action === "stop" ||
        cmd.action === "start"
      ) {
        await refreshStatus()
      }

      await finishCommand(
        cmd.id,
        {
          ok,
          output,
          error,
        },
        db
      )

      log(
        `[ops-agent] command ${cmd.id} (${cmd.serviceId} ${cmd.action}): ${ok ? "succeeded" : "failed"}`
      )
      return true
    } catch (err) {
      log(`[ops-agent] error processing command ${cmd.id}: ${err}`)
      try {
        await finishCommand(
          cmd.id,
          { ok: false, output: "", error: String(err) },
          db
        )
      } catch (finishErr) {
        log(`[ops-agent] finishCommand fallback failed: ${finishErr}`)
      }
      return true
    }
  }

  async function housekeeping(): Promise<void> {
    try {
      const currentTime = now()
      const expired = await expireStaleCommands(currentTime, db)
      const cleaned = await cleanupOldCommands(currentTime, db)
      log(
        `[ops-agent] housekeeping: expired ${expired} stale commands, cleaned ${cleaned} old commands`
      )
    } catch (err) {
      log(`[ops-agent] housekeeping failed: ${err}`)
    }
  }

  return {
    refreshStatus,
    processNextCommand,
    housekeeping,
  }
}
