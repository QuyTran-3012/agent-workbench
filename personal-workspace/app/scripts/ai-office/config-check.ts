import "dotenv/config"
import { loadSeedProfilesFromYaml } from "../../src/modules/ai-office/roles-seed"
import { loadDefaultSkillRegistry, validateStageSkills } from "../../src/modules/ai-office/skills"
import { loadWorkflows } from "../../src/modules/ai-office/workflows"

async function validateConfig() {
  const profiles = loadSeedProfilesFromYaml()
  const { registry, repoRoot, pluginRoot } = await loadDefaultSkillRegistry()
  const workflows = await loadWorkflows()
  const errors: string[] = []
  for (const workflow of workflows.values()) {
    for (const stage of workflow.stages) {
      if (stage.gate || stage.id === "git") continue
      if (!profiles.some((profile) => profile.stage === stage.id && profile.role === stage.role && profile.enabled)) {
        errors.push(`${workflow.id}/${stage.id}: thiếu profile đang bật cho vai trò ${stage.role ?? "(trống)"}`)
      }
    }
  }
  for (const profile of profiles.filter((item) => item.enabled)) {
    const result = await validateStageSkills({ skills: profile.skills ?? [], cli: profile.cli, registry, repoRoot, pluginRoot })
    if (!result.ok) for (const issue of result.issues) {
      errors.push(`${profile.stage}/${profile.role}: ${issue.skill} ${issue.code} ${issue.detail ?? ""}`)
    }
  }
  if (errors.length) {
    for (const error of errors) console.error(error)
    process.exitCode = 1
  } else console.log(`Hợp lệ: ${workflows.size} workflow, ${profiles.length} profile và các skill của profile đang bật.`)
}

async function compareProfiles() {
  const { prisma } = await import("../../src/server/db")
  try {
    const seed = loadSeedProfilesFromYaml()
    const rows = await prisma.aiOfficeAgentProfile.findMany({ where: { projectId: null } })
    const fields = ["cli", "model", "effort", "skills", "permissions", "enabled"] as const
    let differences = 0
    for (const profile of seed) {
      const matches = rows.filter((row) => row.stage === profile.stage && row.role === profile.role)
      if (matches.length !== 1) {
        console.log(`${profile.stage}/${profile.role}: ${matches.length === 0 ? "thiếu trong DB" : `có ${matches.length} profile trong DB`}`)
        differences++
        continue
      }
      const row = matches[0]
      for (const field of fields) {
        const expected = profile[field] ?? null
        const actual = row[field] ?? null
        const normalize = (value: unknown): string => JSON.stringify(value, (_key, item) => item && !Array.isArray(item) && typeof item === "object" ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item)
        if (normalize(expected) !== normalize(actual)) {
          console.log(`${profile.stage}/${profile.role} ${field}: YAML=${JSON.stringify(expected)} DB=${JSON.stringify(actual)}`)
          differences++
        }
      }
    }
    for (const row of rows) if (!seed.some((profile) => profile.stage === row.stage && profile.role === row.role)) {
      console.log(`${row.stage}/${row.role}: chỉ có trong DB`)
      differences++
    }
    console.log(differences ? `Có ${differences} khác biệt.` : "Profile mặc định trong DB khớp YAML.")
  } finally {
    await prisma.$disconnect()
  }
}

const command = process.argv[2]
const action = command === "validate" ? validateConfig : command === "compare" ? compareProfiles : null
if (!action) {
  console.error("Chọn validate hoặc compare")
  process.exitCode = 1
} else {
  action().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
