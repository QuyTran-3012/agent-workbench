import { createHash } from "node:crypto"
import fsp from "node:fs/promises"
import path from "node:path"

export type RuleFile = "global" | "architecture" | "coding" | "testing" | "security" | "deployment" | "browser-qa"

/** Rule files per role; `global` always comes first. Roles not listed get global only. */
export const ROLE_RULES: Record<string, RuleFile[]> = {
  "system-architect": ["global", "architecture"],
  developer: ["global", "coding", "testing"],
  "qa-engineer": ["global", "testing"],
  auditor: ["global", "security"],
  "release-manager": ["global", "deployment"],
  "browser-qa-engineer": ["global", "browser-qa"],
}

export interface PolicyLayer {
  layer: "global" | "role" | "project" | "task"
  source: string
  sha256: string
  /** Frozen rule text, so the agent gets exactly what was hashed even if the file changes later. */
  text: string
}
export interface PolicySnapshot {
  layers: PolicyLayer[]
  sha256: string
}

const sha = (s: string | Buffer) => createHash("sha256").update(s).digest("hex")
const PROJECT_KEY = /^[A-Za-z0-9][A-Za-z0-9_-]*$/

async function readRule(rulesDir: string, rel: string, optional = false): Promise<string | null> {
  try {
    return await fsp.readFile(path.join(rulesDir, rel), "utf-8")
  } catch (e) {
    if (optional && (e as NodeJS.ErrnoException).code === "ENOENT") return null
    throw new Error(`Rule file unreadable: ${rel}`)
  }
}

/** Order: global -> role rules -> projects/<projectKey>.md (if present) -> task rules. Missing required files throw. */
export async function resolvePolicy(input: {
  rulesDir: string
  projectKey?: string | null
  role: string
  taskRules?: string
}): Promise<PolicySnapshot> {
  const layers: PolicyLayer[] = []
  const names = ROLE_RULES[input.role] ?? ["global"]
  for (const name of ["global", ...names.filter((n) => n !== "global")] as RuleFile[]) {
    const text = (await readRule(input.rulesDir, `${name}.md`))!
    layers.push({ layer: name === "global" ? "global" : "role", source: `${name}.md`, sha256: sha(text), text })
  }
  if (input.projectKey) {
    if (!PROJECT_KEY.test(input.projectKey)) throw new Error("Invalid project key for rule lookup")
    const rel = `projects/${input.projectKey}.md`
    const text = await readRule(input.rulesDir, rel, true)
    if (text !== null) layers.push({ layer: "project", source: rel, sha256: sha(text), text })
  }
  if (input.taskRules) layers.push({ layer: "task", source: "task", sha256: sha(input.taskRules), text: input.taskRules })
  // Hash covers source + per-file hash only; the text is already bound through each layer's sha256.
  return { layers, sha256: sha(JSON.stringify(layers.map((l) => ({ layer: l.layer, source: l.source, sha256: l.sha256 })))) }
}

/** Rule files with their hash and the roles that use them (for the admin page). */
export async function listRuleFiles(
  rulesDir: string,
  options?: { includeContent?: boolean }
) {
  const out: { file: string; sha256: string; roles: string[]; content?: string }[] = []
  for (const name of ["global", "architecture", "coding", "testing", "security", "deployment", "browser-qa"] as RuleFile[]) {
    const text = await readRule(rulesDir, `${name}.md`)
    const roles = name === "global" ? ["*"] : Object.keys(ROLE_RULES).filter((r) => ROLE_RULES[r].includes(name))
    out.push({
      file: `${name}.md`,
      sha256: sha(text!),
      roles,
      ...(options?.includeContent ? { content: text! } : {}),
    })
  }
  return out
}

/** Strip rule text from a run policy snapshot; keep layer, source and sha256. */
export function summarizePolicySnapshot(policySnapshot: unknown) {
  if (!policySnapshot || typeof policySnapshot !== "object") return policySnapshot
  const s = policySnapshot as Record<string, unknown>
  const layers = Array.isArray(s.layers)
    ? s.layers.map((l: unknown) => {
        if (!l || typeof l !== "object") return l
        const layerObj = l as Record<string, unknown>
        return {
          layer: layerObj.layer,
          source: layerObj.source,
          sha256: layerObj.sha256,
        }
      })
    : []
  return {
    ...s,
    layers,
  }
}
