import "dotenv/config"
import fsp from "node:fs/promises"
import path from "node:path"
import { parseArgs } from "node:util"
import { prisma } from "../../src/server/db"
import {
  applyDependencyMapService,
  validateDependencyGraph,
  type DependencyMapApplyResult,
} from "../../src/modules/ai-office/service"
import { DependencyMapSchema } from "../../src/modules/ai-office/validation"

const USAGE = `Apply a cross-plan dependency map to an AI Office project (dry-run unless --apply).

  npm run ai-office:apply-dependencies -- --project <key> --file <path> --actor <userId> [--dry-run] [--apply]`

function printSummary(mode: string, projectKey: string, filePath: string, result: DependencyMapApplyResult) {
  console.log(`[${mode}] dependencies for project ${projectKey} from ${filePath}`)
  console.log(`Add (${result.added.length} task(s)):`)
  for (const row of result.added) {
    console.log(`  + ${row.task.padEnd(10)} <- [${row.dependsOn.join(", ")}]`)
  }
  console.log(`Skip (${result.skipped.length} task(s), already present):`)
  for (const row of result.skipped) {
    console.log(`  = ${row.task.padEnd(10)} <- [${row.dependsOn.join(", ")}]`)
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      project: { type: "string" },
      file: { type: "string" },
      actor: { type: "string" },
      "dry-run": { type: "boolean", default: false },
      apply: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
    strict: true,
  })
  if (values.help) return console.log(USAGE)
  if (values.apply && values["dry-run"]) {
    throw new Error("Cannot pass both --apply and --dry-run")
  }
  if (!values.actor) throw new Error("--actor <userId> is required")
  for (const k of ["project", "file"] as const) {
    if (!values[k]) throw new Error(`--${k} is required\n\n${USAGE}`)
  }

  const actor = await prisma.user.findUnique({ where: { id: values.actor }, select: { id: true } })
  if (!actor) throw new Error(`actor user not found: ${values.actor}`)

  const filePath = path.resolve(values.file!)
  const raw = await fsp.readFile(filePath, "utf8")
  const map = DependencyMapSchema.parse(JSON.parse(raw))

  const projectKey = values.project!
  const apply = Boolean(values.apply)
  const mode = apply ? "APPLY" : "DRY-RUN"

  if (!apply) {
    const project = await prisma.aiOfficeProject.findUnique({
      where: { key: projectKey },
      select: { id: true, key: true },
    })
    if (!project) throw new Error(`project not found: ${projectKey}`)

    const [projectTasks, existingRows] = await Promise.all([
      prisma.aiOfficeTask.findMany({
        where: { projectId: project.id },
        select: { key: true },
      }),
      prisma.aiOfficeTaskDependency.findMany({
        where: { task: { projectId: project.id } },
        select: {
          task: { select: { key: true } },
          dependsOnTask: { select: { key: true } },
        },
      }),
    ])

    const preview = validateDependencyGraph({
      knownKeys: projectTasks.map((t) => t.key),
      existingEdges: existingRows.map((e) => ({
        task: e.task.key,
        dependsOn: e.dependsOnTask.key,
      })),
      newEntries: map,
    })

    printSummary(mode, project.key, filePath, preview)
    console.log("Nothing written. Re-run with --apply to write.")
    return
  }

  const result = await applyDependencyMapService(projectKey, map, actor.id)
  printSummary(mode, projectKey, filePath, result)
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
