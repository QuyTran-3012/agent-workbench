import "server-only"

import fs from "node:fs/promises"
import path from "node:path"
import { isRealSandboxIsolationVerified } from "../planning"
import { runSecureProcess, SandboxUnverifiedError } from "../process"
import type { ValidCli } from "../roles"
import { agyFailureDetail, buildAgyArgv, encodeAgyStdin, resolveAgyBinary } from "./agy"
import { buildClaudeArgv, redactSecrets, resolveClaudeBinary } from "./claude"
import { buildCodexArgv, resolveCodexBinary } from "./codex"
import { parseCliUsage } from "./usage"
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
    const prompt = await fs.readFile(req.promptFile)
    const stdin = req.cli === "agy" ? encodeAgyStdin(prompt.toString("utf8")) : prompt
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
    const stdout = res.stdout.length >= 1_000_000 ? `${res.stdout}\n${res.stdoutEnd ?? ""}` : res.stdout
    await fs.writeFile(path.join(req.outputDir, "stdout.log"), redactSecrets(stdout))
    await fs.writeFile(path.join(req.outputDir, "stderr.log"), redactSecrets(res.stderr))
    const codexSandboxFailure = req.cli === "codex" && /bwrap: loopback: Failed RTM_NEWADDR/.test(stdout + res.stderr)
      ? "Codex sandbox không tạo được loopback: bwrap RTM_NEWADDR Operation not permitted"
      : undefined
    const failureDetail = req.cli === "agy" ? agyFailureDetail(stdout) : codexSandboxFailure
    return {
      exitCode: res.exitCode,
      timedOut: res.timedOut,
      errorKind: res.timedOut ? "timeout" : res.exitCode === 0 ? undefined : "crash",
      failureDetail,
      stdoutTail: tailOf(redactSecrets(res.stdout)),
      usage: parseCliUsage(req.cli, stdout),
    }
  }
}
