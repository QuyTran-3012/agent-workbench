/** docker = a service of the main compose file; systemd = a user unit; container = a standalone container by name. */
export type ServiceKind = "docker" | "systemd" | "container"

export type OpsAction = "restart" | "stop" | "start" | "logs"

export type ServiceState =
  | "running"
  | "starting"
  | "unhealthy"
  | "failed"
  | "stopped"
  | "completed"
  | "unknown"

export type CommandStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "expired"

export interface ServiceDef {
  id: string
  kind: ServiceKind
  unit: string
  profile: string | null
  port: number | null
  description: { vi: string; en: string }
  actions: OpsAction[]
  group?: "worker"
  warning?: "web-disconnect" | "muse-profile" | "ai-office-jobs"
}

export interface ServiceStatusView {
  serviceId: string
  state: ServiceState
  detail: string | null
  startedAt: string | null
  restartCount: number | null
  exitCode: number | null
  updatedAt: string | null
}

export interface CommandView {
  id: string
  serviceId: string
  action: OpsAction
  lines: number | null
  status: CommandStatus
  requestedAt: string
  startedAt: string | null
  finishedAt: string | null
  output: string | null
  error: string | null
}

export interface RuntimeSnapshot {
  services: Array<{
    def: ServiceDef
    status: ServiceStatusView | null
    pending: CommandView | null
  }>
  agent: {
    lastSeenAt: string | null
    stale: boolean
  }
  generatedAt: string
}
