import "dotenv/config"
import fsp from "node:fs/promises"
import path from "node:path"
import { parseArgs } from "node:util"
import { prisma } from "../../src/server/db"
import { applyImport, backfillStages, readPlanSource, validateImport, type StageCoverage } from "../../src/modules/ai-office/plan-import"

const USAGE = `Import a plan written outside AI Office as a PLANNED request (dry-run unless --apply).

  npm run ai-office:import-plan -- --project <key> --source-dir <dir> --title <title> \\
      --body-file <file.md> --actor <userId> [--workflow <id>] [--requires-ui] [--artifacts-root <dir>] [--apply]

  npm run ai-office:import-plan -- --backfill-stages <requestId> --actor <userId> [--apply]
      Record completed planning stages for a request that has none (stage files read from its active plan dir).`

function printStages(stages: StageCoverage[]) {
  for (const s of stages) console.log(`  ${s.satisfied ? "complete" : "pending "}  ${s.stage.padEnd(18)} ${s.role}${s.missing.length ? `  (missing: ${s.missing.join(", ")})` : ""}`)
}

async function main() {
  const { values } = parseArgs({
    options: {
      project: { type: "string" },
      "source-dir": { type: "string" },
      title: { type: "string" },
      "body-file": { type: "string" },
      workflow: { type: "string" },
      "requires-ui": { type: "boolean", default: false },
      actor: { type: "string" },
      "artifacts-root": { type: "string" },
      "backfill-stages": { type: "string" },
      apply: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
    strict: true,
  })
  if (values.help) return console.log(USAGE)
  if (!values.actor) throw new Error("--actor <userId> is required")
  const actor = await prisma.user.findUnique({ where: { id: values.actor }, select: { id: true } })
  if (!actor) throw new Error(`actor user not found: ${values.actor}`)
  const mode = values.apply ? "APPLY" : "DRY-RUN"

  if (values["backfill-stages"]) {
    const res = await backfillStages(prisma, values["backfill-stages"], { apply: values.apply, actorId: actor.id })
    console.log(`[${mode}] backfill stages for request ${res.requestId}`)
    printStages(res.stages)
    if (!res.applied) console.log("Nothing written. Re-run with --apply to record these stages.")
    return
  }

  for (const k of ["project", "source-dir", "title", "body-file"] as const) if (!values[k]) throw new Error(`--${k} is required\n\n${USAGE}`)
  const input = {
    projectKey: values.project!,
    source: await readPlanSource(values["source-dir"]!),
    title: values.title!,
    body: await fsp.readFile(path.resolve(values["body-file"]!), "utf8"),
    workflowId: values.workflow,
    requiresUi: values["requires-ui"],
    actorId: actor.id,
    artifactsRoot: values["artifacts-root"] ? path.resolve(values["artifacts-root"]) : undefined,
  }

  const preview = await validateImport(prisma, input)
  console.log(`[${mode}] import "${input.title}" into ${preview.project.key} from ${input.source.dir}`)
  console.log(`Documents (${preview.docs.length}): ${preview.docs.join(", ")}`)
  if (preview.skipped.length) console.log(`Skipped: ${preview.skipped.join(", ")}`)
  console.log("Stages:")
  printStages(preview.stages)
  console.log(`Tasks (${preview.tasks.length}):`)
  for (const t of preview.tasks) console.log(`  ${t.key.padEnd(10)} ${t.workflowId.padEnd(26)} ui=${t.requiresUi ? "y" : "n"}  deps=[${t.dependencies.join(",")}]  ${t.title}`)
  for (const o of preview.overlaps) console.log(`  overlap: ${JSON.stringify(o)}`)

  if (!values.apply) return console.log("Nothing written. Re-run with --apply to import.")
  const res = await applyImport(prisma, input)
  console.log(`Imported request ${res.requestId}, plan ${res.planId}`)
  console.log(`Plan dir: ${res.planDir}`)
  console.log(`Tasks: ${res.taskKeys.join(", ")} (WAITING_APPROVAL)`)
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
