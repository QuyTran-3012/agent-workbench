import "server-only"

import { execFile, type ExecFileException } from "node:child_process"
import type { ExecSpec } from "./commands"

export type ExecResult = {
  ok: boolean
  code: number | null
  stdout: string
  stderr: string
  timedOut: boolean
}

export type ExecFn = (
  spec: ExecSpec,
  opts: { cwd: string; env: Record<string, string>; timeoutMs: number }
) => Promise<ExecResult>

const MAX_BUFFER = 8 * 1024 * 1024

export const runExec: ExecFn = (spec, opts) => {
  return new Promise<ExecResult>((resolve) => {
    execFile(
      spec.file,
      spec.args,
      {
        cwd: opts.cwd,
        env: opts.env as NodeJS.ProcessEnv,
        timeout: opts.timeoutMs,
        maxBuffer: MAX_BUFFER,
        encoding: "utf8",
      },
      (error: ExecFileException | null, stdout: string, stderr: string) => {
        const outStr = stdout ?? ""
        const errStr = stderr ?? ""
        const timedOut = Boolean(error && (error.killed || error.code === "ETIMEDOUT"))

        if (!error) {
          resolve({
            ok: true,
            code: 0,
            stdout: outStr,
            stderr: errStr,
            timedOut: false,
          })
          return
        }

        const rawCode = error.code
        const code =
          typeof rawCode === "number"
            ? rawCode
            : typeof (error as { status?: number }).status === "number"
              ? (error as { status?: number }).status!
              : null

        resolve({
          ok: code === 0 && !timedOut,
          code,
          stdout: outStr,
          stderr: errStr || error.message,
          timedOut,
        })
      }
    )
  })
}
