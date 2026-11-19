import "server-only"

import fs from "node:fs/promises"
import path from "node:path"
import { isRealSandboxIsolationVerified } from "../planning"
import { runSecureProcess, SandboxUnverifiedError } from "../process"
import type { ValidCli } from "../roles"
import { buildAgyArgv, resolveAgyBinary } from "./agy"
import { buildClaudeArgv, redactSecrets, resolveClaudeBinary } from "./claude"
import { buildCodexArgv, resolveCodexBinary } from "./codex"
import { tailOf, type StageRunner, type StageRunRequest } from "./types"

const BUILDERS: Record<ValidCli, (r: StageRunRequest) => string[]> = {
  claude: buildClaudeArgv,
  agy: buildAgyArgv,
  codex: buildCodexArgv,
}

const RESOLVERS: Record<ValidCli, () => Promise<string | null>> = {
  claude: () => resolveClaudeBinary(),
  agy: () => resolveAgyBinary(),
  codex: () => resolveCodexBinary(),
}

/** Fail closed: runs nothing until a verified sandbox exists. Prompt goes via stdin. */
export function createRealStageRunner(): StageRunner {
  return async (req) => {
    if (!isRealSandboxIsolationVerified()) throw new SandboxUnverifiedError()
    const [, ...args] = BUILDERS[req.cli](req)
    const command = await RESOLVERS[req.cli]()
    if (!command || !path.isAbsolute(command)) throw new Error(`Cannot resolve absolute binary path for ${req.cli}`)
    const stdin = await fs.readFile(req.promptFile)
    const res = await runSecureProcess({
      command,
      args,
      cwd: req.cwd,
      timeoutMs: req.timeoutMs,
      stdin,
      signal: req.signal,
      sanitizeEnv: true,
      onSpawn: req.onSpawn,
    })
    return {
      exitCode: res.exitCode,
      timedOut: res.timedOut,
      errorKind: res.timedOut ? "timeout" : res.exitCode === 0 ? undefined : "crash",
      stdoutTail: tailOf(redactSecrets(res.stdout)),
    }
  }
}
