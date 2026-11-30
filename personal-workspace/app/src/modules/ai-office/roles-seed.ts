// Server-only: reads profiles.yaml from disk. Kept out of roles.ts so client components can import roles.ts.
import fs from "node:fs"
import path from "node:path"
import { parse as parseYaml } from "yaml"
import { AgentProfileCreateSchema, assertNonApproverCli, type AgentProfileCreateInput } from "./roles"

/**
 * Loads default seed profiles from profiles.yaml in personal-workspace/ai-office/config/agents/profiles.yaml
 */
export function loadSeedProfilesFromYaml(customPath?: string): AgentProfileCreateInput[] {
  let filePath = customPath
  if (!filePath) {
    // Attempt standard locations
    const possiblePaths = [
      path.resolve(process.cwd(), "../ai-office/config/agents/profiles.yaml"),
      path.resolve(process.cwd(), "ai-office/config/agents/profiles.yaml"),
      path.resolve(__dirname, "../../../../../ai-office/config/agents/profiles.yaml"),
      path.resolve(__dirname, "../../../../ai-office/config/agents/profiles.yaml"),
    ]
    for (const p of possiblePaths) {
      if (fs.existsSync(p)) {
        filePath = p
        break
      }
    }
  }

  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error(`Seed profiles configuration YAML not found at: ${filePath ?? "unknown path"}`)
  }

  const raw = fs.readFileSync(filePath, "utf-8")
  const parsed = parseYaml(raw)
  if (!parsed || !Array.isArray(parsed.profiles)) {
    throw new Error("Invalid profiles.yaml structure: missing 'profiles' array.")
  }

  return parsed.profiles.map((item: unknown) => {
    const validated = AgentProfileCreateSchema.parse(item)
    assertNonApproverCli(validated.role, validated.cli)
    return {
      ...validated,
      // The repository persists permissions JSON, so no Prisma column is needed.
      permissions: {
        ...validated.permissions,
        ...(validated.model_low_risk !== undefined ? { model_low_risk: validated.model_low_risk } : {}),
      },
    }
  })
}
