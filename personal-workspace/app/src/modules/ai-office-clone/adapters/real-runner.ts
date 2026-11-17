import "server-only"

import fs from "node:fs/promises"
import { isRealSandboxIsolationVerified } from "../planning"
import { runSecureProcess, SandboxUnverifiedError } from "../process"
import type { ValidCli } from "../roles"
import { buildAgyArgv } from "./agy"
import { buildClaudeArgv } from "./claude"
import { buildCodexArgv } from "./codex"
import { tailOf, type StageRunner, type StageRunRequest } from "./types"

const BUILDERS: Record<ValidCli, (r: StageRunRequest) => string[]> = {
  claude: buildClaudeArgv,
  agy: buildAgyArgv,
  codex: buildCodexArgv,
}

/** Fail closed: runs nothing until a verified sandbox exists. Prompt goes via stdin. */
export function createRealStageRunner(): StageRunner {
  return async (req) => {
    if (!isRealSandboxIsolationVerified()) throw new SandboxUnverifiedError()
    const [command, ...args] = BUILDERS[req.cli](req)
    const stdin = await fs.readFile(req.promptFile)
    const res = await runSecureProcess({
      command,
      args,
      cwd: req.cwd,
      timeoutMs: req.timeoutMs,
      stdin,
      signal: req.signal,
      sanitizeEnv: true,
    })
    return {
      exitCode: res.exitCode,
      timedOut: res.timedOut,
      errorKind: res.timedOut ? "timeout" : res.exitCode === 0 ? undefined : "crash",
      stdoutTail: tailOf(res.stdout),
    }
  }
}
