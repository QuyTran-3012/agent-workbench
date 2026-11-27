import "server-only"

import * as fsp from "node:fs/promises"
import * as path from "node:path"
import { redactSecrets } from "./adapters/claude"

export const RUN_LOG_MAX_BYTES = 256 * 1024

/**
 * Redact secrets and keep only the last `maxBytes` UTF-8 bytes of a log string.
 */
export function tailAndRedactLog(
  raw: string,
  maxBytes: number = RUN_LOG_MAX_BYTES
): string {
  if (!raw) return ""
  const redacted = redactSecrets(raw)
  const buf = Buffer.from(redacted, "utf8")
  if (buf.length <= maxBytes) return redacted
  return buf.subarray(buf.length - maxBytes).toString("utf8")
}

async function readOptionalFile(filePath: string): Promise<string | null> {
  try {
    return await fsp.readFile(filePath, "utf8")
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null
    throw err
  }
}

/**
 * Persist redacted, last-256KB `stdout.log` and `stderr.log` next to `prompt.md`.
 */
export async function writeStageRunLogs(opts: {
  runDir: string
  outputDir: string
  stdoutFallback?: string
  stderrFallback?: string
  maxBytes?: number
}): Promise<void> {
  const maxBytes = opts.maxBytes ?? RUN_LOG_MAX_BYTES
  const [rawStdout, rawStderr] = await Promise.all([
    readOptionalFile(path.join(opts.outputDir, "stdout.log")),
    readOptionalFile(path.join(opts.outputDir, "stderr.log")),
  ])

  const stdoutContent = tailAndRedactLog(
    rawStdout ?? opts.stdoutFallback ?? "",
    maxBytes
  )
  const stderrContent = tailAndRedactLog(
    rawStderr ?? opts.stderrFallback ?? "",
    maxBytes
  )

  await fsp.mkdir(opts.runDir, { recursive: true })
  await Promise.all([
    fsp.writeFile(path.join(opts.runDir, "stdout.log"), stdoutContent, "utf8"),
    fsp.writeFile(path.join(opts.runDir, "stderr.log"), stderrContent, "utf8"),
  ])
}
