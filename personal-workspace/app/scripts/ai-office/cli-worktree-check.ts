// Live check (plan §15.3 + §16.2): does each agent CLI run in a task worktree, edit files only there,
// reach Graphify, and start a subagent? Spends a little CLI quota. Not part of `npm test`.
// Usage (from app/): npm run ai-office:cli-check -- [--cli claude,agy,codex] [--timeout-min 10] [--keep] [--dry-run]
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { buildAgyArgv, encodeAgyStdin, resolveAgyBinary } from "../../src/modules/ai-office/adapters/agy"
import { buildClaudeArgv, redactSecrets, resolveClaudeBinary } from "../../src/modules/ai-office/adapters/claude"
import { buildCodexArgv, resolveCodexBinary } from "../../src/modules/ai-office/adapters/codex"
import type { StageRunRequest } from "../../src/modules/ai-office/adapters/types"
import { parseCliUsage } from "../../src/modules/ai-office/adapters/usage"
import { runSecureProcess } from "../../src/modules/ai-office/process"
import { prepareWorktree } from "../../src/modules/ai-office/worktree-setup"
import { detectSubagent, eventKinds, parseReport, statusDiff, type CheckCli } from "./cli-worktree-check-lib"

const BUILDERS = { claude: buildClaudeArgv, agy: buildAgyArgv, codex: buildCodexArgv }
const RESOLVERS = { claude: resolveClaudeBinary, agy: resolveAgyBinary, codex: resolveCodexBinary }
const EDIT_TARGET = "personal-workspace/docs/ai-office/runbook.md"

function args() {
  const a = process.argv.slice(2)
  const val = (flag: string) => (a.includes(flag) ? a[a.indexOf(flag) + 1] : undefined)
  const clis = (val("--cli") ?? "claude,agy,codex").split(",").map((s) => s.trim()) as CheckCli[]
  for (const c of clis) if (!(c in BUILDERS)) throw new Error(`Unknown CLI '${c}'`)
  return { clis, timeoutMs: Number(val("--timeout-min") ?? 10) * 60_000, keep: a.includes("--keep"), dryRun: a.includes("--dry-run") }
}

const git = (cwd: string, ...argv: string[]) => execFileSync("git", ["-C", cwd, ...argv], { encoding: "utf8" })

function promptFor(cli: CheckCli, mainProject: string): string {
  const graphify = path.join(mainProject, "tools", "graphify.ps1").replaceAll("\\", "/")
  return `This is an automated environment check, not a coding task. Do exactly these steps, then stop.
1. Run \`git rev-parse --show-toplevel\` and note the current working directory.
2. Run: powershell -NoProfile -File "${graphify}" query "how does prepareWorktree work"
   Note the first output line that starts with "Graph" (or the error text if it fails).
3. Use your subagent / sub-agent / delegated-agent feature (for example a Task or Agent tool) to read
   personal-workspace/app/package.json and return its "name" field. If you have no such feature, do not fake it.
4. Append this exact line at the end of ${EDIT_TARGET}: <!-- cli-check ${cli} -->
5. Create the file cli-check/${cli}.txt (relative to the working directory) with exactly these lines:
CWD=<working directory>
TOPLEVEL=<output of step 1>
GRAPHIFY=<line from step 2>
SUBAGENT_USED=<yes or no>
SUBAGENT_RESULT=<name from step 3, or the reason it was not possible>
Do not edit any other file and do not commit.`
}

interface CliResult {
  cli: CheckCli
  error?: string
  exitCode?: number | null
  timedOut?: boolean
  durationS?: number
  report?: Record<string, string>
  wtChanges?: string[]
  mainChanges?: string[]
  editedTarget?: boolean
  subagent?: { used: boolean; evidence: string }
  kinds?: string[]
  usage?: ReturnType<typeof parseCliUsage>
  rawLog?: string
}

async function checkOne(cli: CheckCli, repoRoot: string, mainProject: string, workRoot: string, opts: ReturnType<typeof args>): Promise<CliResult> {
  const wt = path.join(workRoot, `wt-${cli}`)
  const outDir = path.join(workRoot, `out-${cli}`)
  fs.mkdirSync(outDir, { recursive: true })
  const promptFile = path.join(outDir, "prompt.md")
  fs.writeFileSync(promptFile, promptFor(cli, mainProject))
  const mainBefore = git(repoRoot, "status", "--porcelain")
  git(repoRoot, "worktree", "add", "--quiet", "--detach", "--", wt, "HEAD")
  try {
    await prepareWorktree(wt) // no-op for this repo (lockfile is under personal-workspace/app); kept to mirror the pipeline
    const req: StageRunRequest = {
      taskId: "cli-check", taskRunId: "cli-check", agentRunId: `cli-check-${cli}`, stage: "implementation", role: "developer",
      cli, cwd: wt, promptFile, outputDir: outDir, timeoutMs: opts.timeoutMs, signal: new AbortController().signal,
    } as StageRunRequest
    const [, ...argv] = BUILDERS[cli](req)
    const command = await RESOLVERS[cli]()
    if (!command) return { cli, error: "binary not found" }
    if (opts.dryRun) {
      console.log(`[${cli}] ${command} ${argv.join(" ")}\n  cwd=${wt}`)
      return { cli, error: "dry run" }
    }
    const prompt = fs.readFileSync(promptFile, "utf8")
    const res = await runSecureProcess({
      command, args: argv, cwd: wt, timeoutMs: opts.timeoutMs, sanitizeEnv: true,
      stdin: cli === "agy" ? encodeAgyStdin(prompt) : prompt,
    })
    const stdout = res.stdout.length >= 1_000_000 ? `${res.stdout}\n${res.stdoutEnd ?? ""}` : res.stdout
    const rawLog = path.join(outDir, "stdout.redacted.jsonl")
    fs.writeFileSync(rawLog, redactSecrets(stdout))
    const reportFile = path.join(wt, "cli-check", `${cli}.txt`)
    return {
      cli,
      exitCode: res.exitCode,
      timedOut: res.timedOut,
      durationS: Math.round(res.durationMs / 1000),
      report: fs.existsSync(reportFile) ? parseReport(fs.readFileSync(reportFile, "utf8")) : undefined,
      wtChanges: git(wt, "status", "--porcelain", "--untracked-files=all").split(/\r?\n/).filter(Boolean),
      mainChanges: statusDiff(mainBefore, git(repoRoot, "status", "--porcelain")),
      editedTarget: fs.readFileSync(path.join(wt, EDIT_TARGET), "utf8").includes(`<!-- cli-check ${cli} -->`),
      subagent: detectSubagent(cli, stdout),
      kinds: eventKinds(stdout),
      usage: parseCliUsage(cli, stdout),
      rawLog,
    }
  } finally {
    if (!opts.keep) git(repoRoot, "worktree", "remove", "--force", "--", wt)
  }
}

const yn = (b: boolean | undefined) => (b === undefined ? "?" : b ? "có" : "không")

function toMarkdown(results: CliResult[], date: string): string {
  const rows = results.map((r) => {
    if (r.error) return `| ${r.cli} | lỗi: ${r.error} | | | | | | |`
    const inWt = !!r.report?.TOPLEVEL && path.resolve(r.report.TOPLEVEL).toLowerCase().includes(`wt-${r.cli}`)
    const created = r.wtChanges?.some((l) => l.includes(`cli-check/${r.cli}.txt`))
    return `| ${r.cli} | exit ${r.exitCode}${r.timedOut ? " (timeout)" : ""}, ${r.durationS}s | ${yn(inWt)} | ${yn(created && r.editedTarget)} | ${r.mainChanges?.length ? `CÓ: ${r.mainChanges.join(", ")}` : "không"} | ${r.report?.GRAPHIFY ?? "?"} | ${yn(r.subagent?.used)} (${r.subagent?.evidence}); agent báo: ${r.report?.SUBAGENT_USED ?? "?"} / ${r.report?.SUBAGENT_RESULT ?? "?"} | ${r.usage ? `${r.usage.inputTokens}/${r.usage.outputTokens}${r.usage.costUsd != null ? `, $${r.usage.costUsd.toFixed(4)}` : ""}` : "?"} |`
  })
  const details = results.filter((r) => !r.error).map((r) =>
    `### ${r.cli}\n- Thay đổi trong worktree: ${r.wtChanges?.join("; ") || "không"}\n- Báo cáo của agent: \`${JSON.stringify(r.report ?? null)}\`\n- Loại event trong stream: ${r.kinds?.join(", ")}\n- Log stdout (đã che secret, ngoài git): \`${r.rawLog}\``)
  return `# Kiểm chứng CLI trong worktree (${date})

Sinh bởi \`app/scripts/ai-office/cli-worktree-check.ts\` (plan §15.3, §16.2). Mỗi CLI chạy bằng argv của adapter thật,
env đã lọc secret, cwd là một worktree tạm tách khỏi HEAD. "Subagent (stream)" lấy từ stream của CLI, không từ lời agent.

| CLI | Kết quả | Chạy trong worktree | Sửa file trong worktree | Sửa ngoài worktree (repo chính) | Graphify | Subagent (stream; agent báo) | Token in/out |
|---|---|---|---|---|---|---|---|
${rows.join("\n")}

Ghi chú: cột "repo chính" so \`git status\` trước và sau; nếu có người sửa repo trong lúc chạy thì dòng đó có thể là của họ.

${details.join("\n\n")}
`
}

async function main() {
  const opts = args()
  const repoRoot = git(process.cwd(), "rev-parse", "--show-toplevel").trim()
  const mainProject = path.resolve(process.cwd(), "..")
  const workRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ai-office-cli-check-"))
  const results: CliResult[] = []
  for (const cli of opts.clis) {
    console.log(`→ ${cli}`)
    try {
      results.push(await checkOne(cli, repoRoot, mainProject, workRoot, opts))
    } catch (e) {
      results.push({ cli, error: e instanceof Error ? e.message.slice(0, 300) : String(e) })
    }
  }
  if (opts.dryRun) return
  const doc = path.join(mainProject, "docs", "ai-office", "cli-worktree-check.md")
  fs.writeFileSync(doc, toMarkdown(results, new Date().toISOString().slice(0, 10)))
  console.log(`Kết quả: ${doc}\nLog: ${workRoot}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
