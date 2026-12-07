import { OPS_AGENT_ID, SERVICES } from "./registry"
import type { ServiceState } from "./types"

export type StatusRow = {
  state: ServiceState
  detail: string | null
  startedAt: Date | null
  restartCount: number | null
  exitCode: number | null
}

interface DockerInspectEntry {
  Config?: {
    Labels?: Record<string, string>
  }
  State?: {
    Status?: string
    Health?: {
      Status?: string
    }
    ExitCode?: number
    StartedAt?: string
  }
  RestartCount?: number
}

export function parseDockerInspect(
  json: string,
  now: Date
): Map<string, StatusRow> {
  void now
  const result = new Map<string, StatusRow>()

  let entries: unknown
  try {
    entries = JSON.parse(json)
  } catch {
    return result
  }

  if (!Array.isArray(entries)) {
    return result
  }

  for (const item of entries) {
    const entry = item as DockerInspectEntry
    const serviceName = entry.Config?.Labels?.["com.docker.compose.service"]
    if (!serviceName || typeof serviceName !== "string") {
      continue
    }

    const rawStatus = (entry.State?.Status ?? "").toLowerCase()
    const healthStatus = entry.State?.Health?.Status?.toLowerCase()
    const rawExitCode = entry.State?.ExitCode
    const exitCode = typeof rawExitCode === "number" ? rawExitCode : null
    const restartCount =
      typeof entry.RestartCount === "number" ? entry.RestartCount : null

    let state: ServiceState
    let detail: string | null = null

    if (rawStatus === "running") {
      if (healthStatus === "starting") {
        state = "starting"
      } else if (healthStatus === "unhealthy") {
        state = "unhealthy"
      } else {
        state = "running"
      }
    } else if (rawStatus === "restarting") {
      state = "failed"
      detail = "restarting"
    } else if (rawStatus === "exited" || rawStatus === "dead") {
      if (serviceName === "migrate" && exitCode === 0) {
        state = "completed"
      } else if (exitCode !== null && [0, 130, 137, 143].includes(exitCode)) {
        state = "stopped"
      } else {
        state = "failed"
        detail = exitCode !== null ? `exit ${exitCode}` : "exit unknown"
      }
    } else if (rawStatus === "created" || rawStatus === "paused") {
      state = "stopped"
      detail = entry.State?.Status ?? rawStatus
    } else {
      state = "stopped"
      detail = entry.State?.Status ?? rawStatus
    }

    let startedAt: Date | null = null
    if (
      (state === "running" || state === "starting" || state === "unhealthy") &&
      entry.State?.StartedAt
    ) {
      const parsed = new Date(entry.State.StartedAt)
      if (!isNaN(parsed.getTime()) && parsed.getFullYear() > 2000) {
        startedAt = parsed
      }
    }

    result.set(serviceName, {
      state,
      detail,
      startedAt,
      restartCount,
      exitCode,
    })
  }

  return result
}

export function parseSystemdShow(text: string): StatusRow {
  const props: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf("=")
    if (idx !== -1) {
      const key = line.slice(0, idx).trim()
      const value = line.slice(idx + 1).trim()
      props[key] = value
    }
  }

  const loadState = props["LoadState"]
  const activeState = props["ActiveState"]
  const subState = props["SubState"] || null
  const execMainStartTimestamp = props["ExecMainStartTimestamp"]
  const rawNRestarts = props["NRestarts"]
  const rawExecMainStatus = props["ExecMainStatus"]

  let state: ServiceState
  if (loadState === "not-found") {
    state = "unknown"
  } else {
    switch (activeState) {
      case "active":
        state = "running"
        break
      case "activating":
      case "reloading":
        state = "starting"
        break
      case "failed":
        state = "failed"
        break
      case "inactive":
      case "deactivating":
        state = "stopped"
        break
      default:
        state = "unknown"
        break
    }
  }

  const detail = subState

  let startedAt: Date | null = null
  if ((state === "running" || state === "starting") && execMainStartTimestamp) {
    let cleanTs = execMainStartTimestamp
    if (cleanTs.startsWith("@")) {
      cleanTs = cleanTs.slice(1)
    }
    const sec = Number(cleanTs)
    if (!isNaN(sec) && sec > 0) {
      startedAt = new Date(sec * 1000)
    }
  }

  let restartCount: number | null = null
  if (rawNRestarts !== undefined && rawNRestarts !== "") {
    const parsed = Number(rawNRestarts)
    if (!isNaN(parsed)) {
      restartCount = parsed
    }
  }

  let exitCode: number | null = null
  if (rawExecMainStatus !== undefined && rawExecMainStatus !== "") {
    const parsed = Number(rawExecMainStatus)
    if (!isNaN(parsed)) {
      exitCode = parsed
    }
  }

  return {
    state,
    detail,
    startedAt,
    restartCount,
    exitCode,
  }
}

/** Statuses of standalone containers, keyed by container name (`docker inspect <name>...`). */
export function parseContainerInspect(json: string, now: Date): Map<string, StatusRow> {
  let entries: unknown
  try {
    entries = JSON.parse(json)
  } catch {
    return new Map()
  }
  if (!Array.isArray(entries)) return new Map()
  const labelled = entries.map((item) => {
    const entry = item as DockerInspectEntry & { Name?: string }
    const name = String(entry.Name ?? "").replace(/^\//, "")
    return { ...entry, Config: { ...entry.Config, Labels: { ...entry.Config?.Labels, "com.docker.compose.service": name } } }
  })
  return parseDockerInspect(JSON.stringify(labelled), now)
}

export function buildStatusRows(
  dockerMap: Map<string, StatusRow>,
  systemdRows: Map<string, StatusRow>,
  containerRows: Map<string, StatusRow> = new Map()
): Map<string, StatusRow> {
  const result = new Map<string, StatusRow>()

  for (const def of SERVICES) {
    if (def.id === OPS_AGENT_ID) {
      continue
    }

    if (def.kind === "docker") {
      const row = dockerMap.get(def.id)
      if (row) {
        result.set(def.id, row)
      } else {
        result.set(def.id, {
          state: "unknown",
          detail: "not created",
          startedAt: null,
          restartCount: null,
          exitCode: null,
        })
      }
    } else if (def.kind === "container") {
      result.set(
        def.id,
        containerRows.get(def.unit) ?? { state: "unknown", detail: "not created", startedAt: null, restartCount: null, exitCode: null }
      )
    } else if (def.kind === "systemd") {
      const row = systemdRows.get(def.id)
      if (row) {
        result.set(def.id, row)
      } else {
        result.set(def.id, {
          state: "unknown",
          detail: "not-found",
          startedAt: null,
          restartCount: null,
          exitCode: null,
        })
      }
    }
  }

  return result
}
