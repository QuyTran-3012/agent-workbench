import type { SkillRegistryEntry } from "./skills"

export type TaskScope = {
  requiresUi: boolean
  touchesBackend: boolean
}

export function resolveTaskScope(input: {
  requiresUi: boolean
  execution: { touchesBackend?: boolean } | undefined
}): TaskScope {
  const touchesBackend = input.execution
    ? (input.execution.touchesBackend ?? true)
    : !input.requiresUi

  return {
    requiresUi: input.requiresUi,
    touchesBackend,
  }
}

export function filterSkillsByScope(
  skills: string[],
  registry: Pick<SkillRegistryEntry, "id" | "appliesTo">[],
  scope: TaskScope
): string[] {
  const byId = new Map(registry.map((e) => [e.id, e]))

  return skills.filter((skillId) => {
    const entry = byId.get(skillId)
    if (!entry || !entry.appliesTo) return true
    if (entry.appliesTo === "ui" && !scope.requiresUi) return false
    if (entry.appliesTo === "backend" && !scope.touchesBackend) return false
    return true
  })
}
