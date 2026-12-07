import { describe, expect, it } from "vitest"
import { filterSkillsByScope, resolveTaskScope } from "./skill-scope"

describe("skill-scope", () => {
  const registry = [
    { id: "shadcn", appliesTo: "ui" as const },
    { id: "prisma-client-api", appliesTo: "backend" as const },
    { id: "test-driven-development" },
  ]
  const all = ["shadcn", "prisma-client-api", "test-driven-development", "not-in-registry"]

  it("keeps only UI skills for a UI-only task", () =>
    expect(filterSkillsByScope(all, registry, { requiresUi: true, touchesBackend: false }))
      .toEqual(["shadcn", "test-driven-development", "not-in-registry"]))

  it("keeps only backend skills for a backend-only task", () =>
    expect(filterSkillsByScope(all, registry, { requiresUi: false, touchesBackend: true }))
      .toEqual(["prisma-client-api", "test-driven-development", "not-in-registry"]))

  it("keeps everything for a task that touches both", () =>
    expect(filterSkillsByScope(all, registry, { requiresUi: true, touchesBackend: true })).toEqual(all))

  it("legacy task without tasks.json item: touchesBackend = !requiresUi", () => {
    expect(resolveTaskScope({ requiresUi: true, execution: undefined })).toEqual({ requiresUi: true, touchesBackend: false })
    expect(resolveTaskScope({ requiresUi: false, execution: undefined })).toEqual({ requiresUi: false, touchesBackend: true })
  })

  it("tasks.json item without the flag defaults to touchesBackend = true", () =>
    expect(resolveTaskScope({ requiresUi: true, execution: {} })).toEqual({ requiresUi: true, touchesBackend: true }))
})
