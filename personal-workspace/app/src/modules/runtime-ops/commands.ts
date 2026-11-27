import type { OpsAction, ServiceDef } from "./types"

export type ExecSpec = {
  file: string
  args: string[]
}

export const COMMAND_TIMEOUT_MS = 120_000

export function composeBase(): string[] {
  return [
    "compose",
    "--profile",
    "muse",
    "--profile",
    "crawl",
    "--profile",
    "tts",
    "--profile",
    "prod",
  ]
}

export function buildCommand(
  def: ServiceDef,
  action: OpsAction,
  lines?: number
): ExecSpec {
  if (!def.actions.includes(action)) {
    throw new Error(
      `Action "${action}" is not allowed for service "${def.id}"`
    )
  }

  const lineCount = String(lines ?? 200)

  if (def.kind === "docker") {
    switch (action) {
      case "restart":
        return {
          file: "docker",
          args: [...composeBase(), "restart", def.unit],
        }
      case "stop":
        return {
          file: "docker",
          args: [...composeBase(), "stop", def.unit],
        }
      case "start":
        return {
          file: "docker",
          args: [...composeBase(), "up", "-d", "--no-build", "--no-deps", def.unit],
        }
      case "logs":
        return {
          file: "docker",
          args: [...composeBase(), "logs", "--no-color", "--tail", lineCount, def.unit],
        }
    }
  }

  if (def.kind === "systemd") {
    switch (action) {
      case "restart":
      case "stop":
      case "start":
        return {
          file: "systemctl",
          args: ["--user", action, def.unit],
        }
      case "logs":
        return {
          file: "journalctl",
          args: [
            "--user",
            "-u",
            def.unit,
            "-n",
            lineCount,
            "--no-pager",
            "-o",
            "short-iso",
          ],
        }
    }
  }

  if (def.kind === "container") {
    switch (action) {
      case "restart":
      case "stop":
      case "start":
        return { file: "docker", args: [action, def.unit] }
      case "logs":
        return { file: "docker", args: ["logs", "--tail", lineCount, def.unit] }
    }
  }

  throw new Error(`Unsupported service kind: ${(def as ServiceDef).kind}`)
}

export function buildDockerPsCommand(): ExecSpec {
  return {
    file: "docker",
    args: [...composeBase(), "ps", "-a", "-q"],
  }
}

export function buildDockerInspectCommand(ids: string[]): ExecSpec {
  return {
    file: "docker",
    args: ["inspect", ...ids],
  }
}

export function buildSystemdShowCommand(unit: string): ExecSpec {
  return {
    file: "systemctl",
    args: [
      "--user",
      "show",
      unit,
      "--property=ActiveState,SubState,ExecMainStartTimestamp,NRestarts,ExecMainStatus,LoadState",
      "--timestamp=unix",
    ],
  }
}

const ALLOWED_CHILD_ENV_KEYS = [
  "PATH",
  "HOME",
  "XDG_RUNTIME_DIR",
  "DBUS_SESSION_BUS_ADDRESS",
] as const

export function buildChildEnv(
  env: NodeJS.ProcessEnv
): Record<string, string> {
  const result: Record<string, string> = {}
  for (const key of ALLOWED_CHILD_ENV_KEYS) {
    const val = env[key]
    if (val !== undefined) {
      result[key] = val
    }
  }
  return result
}
