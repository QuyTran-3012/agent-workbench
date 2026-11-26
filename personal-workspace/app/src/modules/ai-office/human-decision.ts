import { readArtifact, assertSafeArtifactPath, DEFAULT_ARTIFACTS_ROOT } from "./artifacts"
import { recordAuditLog } from "./audit"
import { recordEvent, type PrismaTransactionClient } from "./events"
import { loadTaskExecution } from "./task-execution"

export interface HumanFinding {
  title: string
  problem: string
  fix: string
  /** Files outside the approved scope that the fix needs. */
  scopeFiles: string[]
}

export interface TaskDecision {
  findings: HumanFinding[]
  /** Union of the new files across findings; what "Duyệt" adds to the task's approved scope. */
  scopeFiles: string[]
}

const field = (chunk: string, name: string, next: string[]) => {
  const m = new RegExp(`^\\s*${name}:\\s*([\\s\\S]*?)(?=^\\s*(?:${next.join("|")}):|$(?![\\s\\S]))`, "im").exec(chunk)
  return m?.[1].trim() ?? ""
}

/** Findings the developer agent cannot fix (Owner: human), with the extra files each one needs. */
export function parseHumanFindings(review: string, approved: string[]): HumanFinding[] {
  const lines = review.split("\n")
  const starts = lines.flatMap((l, i) => (/^\s*File:/i.test(l) ? [i] : []))
  const findings: HumanFinding[] = []
  starts.forEach((start, n) => {
    const chunk = lines.slice(start, starts[n + 1] ?? lines.length).join("\n")
    if (!/^\s*Owner:\s*human\s*$/im.test(chunk)) return
    const title = lines.slice(0, start).reverse().find((l) => l.trim() && !/^\s*(Verdict:|---)/i.test(l))?.replace(/^[#*\s\d.]+|\*+$/g, "").trim() ?? "Cần quyết định"
    const fix = field(chunk, "Fix", ["Owner"])
    const explicit = [...chunk.matchAll(/^\s*Scope:\s*(.+)$/gim)].flatMap((m) => m[1].split(",").map((s) => s.trim().replace(/^`|`$/g, "")))
    // shortcut: older reviews have no `Scope:` line, so fall back to backticked paths in Fix; upgrade once reviews always carry Scope.
    const guessed = [...fix.matchAll(/`([^`\s]*(?:\/|^\.)[^`\s]*)`/g)].map((m) => m[1]).filter((p) => /[\w.-]\/[\w.-]+/.test(p))
    const scopeFiles = [...new Set((explicit.length ? explicit : guessed).filter((p) => p && !approved.includes(p)))]
    findings.push({ title, problem: field(chunk, "Problem", ["Fix", "Owner"]), fix, scopeFiles })
  })
  return findings
}

/** Files a person approved for this task after the plan was approved (newest grants add up). */
export async function approvedScopeGrants(db: PrismaTransactionClient, taskId: string): Promise<string[]> {
  const events = await db.aiOfficeEvent.findMany({ where: { taskId, type: "task.scope_approved" }, orderBy: { id: "asc" } })
  return [...new Set(events.flatMap((e) => ((e.payload as { files?: string[] } | null)?.files ?? [])))]
}

/** The open question for a task that stopped because every remaining finding needs a person; null otherwise (legacy tasks only). */
export async function getTaskDecision(
  db: PrismaTransactionClient,
  taskId: string,
  artifactsRoot = DEFAULT_ARTIFACTS_ROOT
): Promise<TaskDecision | null> {
  const task = await db.aiOfficeTask.findUnique({ where: { id: taskId }, include: { plan: true } })
  if (!task || task.state !== "NEEDS_INPUT") return null
  const failure = await db.aiOfficeEvent.findFirst({ where: { taskId, type: "task.needs_input" }, orderBy: { id: "desc" } })
  const payload = failure?.payload as { stage?: string; reason?: string; agentRunId?: string; inputKind?: string } | undefined
  if (!payload?.agentRunId || payload.inputKind) return null
  const execution = await loadTaskExecution(db, task.plan, task)
  const approved = [...(execution?.allowedFiles ?? []), ...(await approvedScopeGrants(db, taskId))]
  let review = ""
  try {
    review = (await readArtifact(assertSafeArtifactPath(artifactsRoot, `${taskId}/${payload.agentRunId}/out`), "final-review.md")).content
  } catch {
    return null
  }
  const findings = parseHumanFindings(review, approved)
  if (!findings.length) return null
  return { findings, scopeFiles: [...new Set(findings.flatMap((f) => f.scopeFiles))] }
}

/** Person approves extra files for one task. The plan itself is untouched; the grant is an event + audit entry. */
export async function approveTaskScope(
  tx: PrismaTransactionClient,
  input: { taskId: string; projectId: string; files: string[]; actorId: string }
) {
  const files = input.files.filter((f) => f && !f.startsWith("/") && !f.split("/").includes(".."))
  if (!files.length) throw new Error("Không có file hợp lệ để duyệt.")
  await recordEvent(tx, { projectId: input.projectId, taskId: input.taskId, type: "task.scope_approved", payload: { files, actorId: input.actorId } })
  await recordAuditLog(tx, { actor: input.actorId, action: "task.scope_approved", target: input.taskId, after: { files } })
  return files
}
