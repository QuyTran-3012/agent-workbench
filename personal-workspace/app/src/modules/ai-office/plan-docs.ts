import fsp from "node:fs/promises"
import path from "node:path"
import type { PrismaClient } from "@/generated/prisma/client"
import { DEFAULT_ARTIFACTS_ROOT } from "./artifacts"
import type { TaskPlanItem } from "./validation"

/** Brief file of a task, next to plan.md; the prompt of every stage points here. */
export const briefPath = (planDir: string, key: string) => path.join(planDir, `${key}.brief.md`)
export const reportPath = (planDir: string, key: string) => path.join(planDir, `${key}.report.md`)

const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "- (not specified)")

/** One brief per task (delegate-plan style): scope, allowed files, verification loop. Best effort. */
export async function writeTaskBriefs(planDir: string, items: { key: string; item: TaskPlanItem }[]): Promise<void> {
  try {
    await fsp.mkdir(planDir, { recursive: true })
    for (const { key, item } of items) {
      const body = [
        `# ${key} — ${item.title}`,
        "",
        "<task>",
        item.description ?? item.title,
        "",
        "Files you may change:",
        list(item.allowedFiles),
        "Anything else is out of scope: if you must touch it, say so in your report instead of doing it silently.",
        item.dependencies.length ? `\nDepends on: ${item.dependencies.join(", ")} (read their ${"`<KEY>.report.md`"} in this folder).` : "",
        "</task>",
        "",
        "<verification_loop>",
        list(item.verification),
        "</verification_loop>",
        "",
      ].join("\n")
      await fsp.writeFile(briefPath(planDir, key), body)
    }
  } catch {
    /* the prompt still carries the title and description */
  }
}

/**
 * progress.md of a plan, rebuilt from the database (which stays the source of truth), and
 * `<KEY>.report.md` copied from each task's latest accepted final-review.
 */
export async function writePlanProgress(db: PrismaClient, planId: string, artifactsRoot?: string): Promise<void> {
  try {
    const plan = await db.aiOfficePlan.findUnique({ where: { id: planId }, include: { tasks: { orderBy: { key: "asc" } } } })
    if (!plan) return
    if (!plan.artifactDir) return
    const planDir = plan.artifactDir
    const rows: string[] = []
    for (const t of plan.tasks) {
      const done = await db.aiOfficeAgentRun.findFirst({
        where: { stage: "final-review", status: "succeeded", taskRun: { taskId: t.id } },
        orderBy: { createdAt: "desc" },
      })
      let report = ""
      if (done) {
        try {
          const src = path.join(artifactsRoot ?? DEFAULT_ARTIFACTS_ROOT, t.id, done.id, "out", "final-review.md")
          await fsp.copyFile(src, reportPath(planDir, t.key))
          report = `${t.key}.report.md`
        } catch {
          /* no report yet */
        }
      }
      rows.push(`| ${t.key} | ${t.title.replace(/\|/g, "/")} | ${t.state} | ${report} |`)
    }
    const md = [`# Progress — plan ${plan.planVersion}`, "", `Updated ${new Date().toISOString()} (generated from the database).`, "", "| Task | Title | State | Report |", "|---|---|---|---|", ...rows, ""].join("\n")
    await fsp.writeFile(path.join(planDir, "progress.md"), md)
  } catch {
    /* progress is informational */
  }
}
