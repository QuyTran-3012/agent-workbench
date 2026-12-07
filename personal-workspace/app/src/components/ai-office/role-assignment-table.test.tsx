import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import {
  RoleAssignmentTable,
  type EditableProfile,
  type ProjectOption,
} from "./role-assignment-table"

describe("RoleAssignmentTable Component", () => {
  const sampleProjects: ProjectOption[] = [
    { id: "prj-1", key: "personal-workspace", name: "Personal Workspace" },
  ]

  const sampleProfilesWithConflict: EditableProfile[] = [
    {
      id: "prof-1",
      stage: "requirements",
      role: "requirement-analyst",
      cli: "claude",
      model: "opus",
      effort: "high",
      skills: ["grilling"],
      permissions: {},
      enabled: true,
      version: 1,
    },
    {
      id: "prof-2",
      stage: "approval",
      role: "plan-approver",
      cli: "",
      model: null,
      effort: null,
      skills: [],
      permissions: {},
      enabled: true,
      version: 1,
    },
    {
      id: "prof-3",
      stage: "implementation",
      role: "developer",
      cli: "agy",
      model: "gemini-4-hydrogen-high",
      effort: "high",
      skills: ["shadcn"],
      permissions: {},
      enabled: true,
      version: 1,
    },
    {
      id: "prof-4",
      stage: "verification",
      role: "qa-engineer",
      cli: "agy", // Same CLI as developer -> conflict!
      model: "gemini-4-hydrogen-high",
      effort: "medium",
      skills: [],
      permissions: {},
      enabled: true,
      version: 1,
    },
  ]

  const sampleProfilesNoConflict: EditableProfile[] = [
    {
      ...sampleProfilesWithConflict[2],
      cli: "agy",
    },
    {
      ...sampleProfilesWithConflict[3],
      cli: "codex", // Different CLI -> no conflict!
    },
  ]

  it("renders role rows, version badges, and approver notice for human approver", () => {
    const html = renderToString(
      <RoleAssignmentTable
        initialProfiles={sampleProfilesWithConflict}
        projects={sampleProjects}
        locale="vi"
      />
    )

    expect(html).toContain("requirement-analyst")
    expect(html).toContain("developer")
    expect(html).toContain("qa-engineer")
    expect(html).toContain("plan-approver")
    expect(html).toContain("Cổng người")
    expect(html).toContain("Cổng người duyệt không thể gán CLI.")
    expect(html).toMatch(/v\s*(?:<!-- -->)?\s*1/)
  })

  it("displays developer and QA CLI conflict warning banner when they share the same CLI", () => {
    const html = renderToString(
      <RoleAssignmentTable
        initialProfiles={sampleProfilesWithConflict}
        projects={sampleProjects}
        locale="vi"
      />
    )

    expect(html).toContain("Cảnh báo tính độc lập kiểm thử")
    expect(html).toContain("Developer và QA Engineer đang dùng chung CLI &#x27;agy&#x27;")
  })

  it("does not display conflict banner when developer and QA use different CLIs", () => {
    const html = renderToString(
      <RoleAssignmentTable
        initialProfiles={sampleProfilesNoConflict}
        projects={sampleProjects}
        locale="vi"
      />
    )

    expect(html).not.toContain("Cảnh báo tính độc lập kiểm thử")
  })

  it("renders scope badge next to skill name when skillScopes is provided", () => {
    const html = renderToString(
      <RoleAssignmentTable
        initialProfiles={sampleProfilesNoConflict}
        projects={sampleProjects}
        locale="vi"
        skillScopes={{ shadcn: "ui" }}
      />
    )
    expect(html).toContain("shadcn")
    expect(html).toContain("UI")
  })

  it("renders English locale correctly", () => {
    const html = renderToString(
      <RoleAssignmentTable
        initialProfiles={sampleProfilesNoConflict}
        projects={sampleProjects}
        locale="en"
      />
    )

    expect(html).toContain("Role &amp; CLI Assignment")
    expect(html).toContain("Save Roles")
  })

  it("renders model and effort as selects with options and preserves legacy values", () => {
    const legacyProfile: EditableProfile = {
      id: "prof-legacy",
      stage: "implementation",
      role: "developer",
      cli: "agy",
      model: "legacy-custom-model",
      effort: "custom-effort",
      skills: [],
      permissions: {},
      enabled: true,
      version: 1,
    }

    const html = renderToString(
      <RoleAssignmentTable
        initialProfiles={[legacyProfile]}
        projects={sampleProjects}
        locale="vi"
      />
    )

    // Select elements
    expect(html).toContain('aria-label="Model for developer"')
    expect(html).toContain('aria-label="Effort for developer"')

    // Catalog models for agy
    expect(html).toContain("gemini-4-hydrogen-medium")
    expect(html).toContain("gemini-4-hydrogen-high")

    // Preserved legacy model option
    expect(html).toContain('value="legacy-custom-model"')
    expect(html).toContain("legacy-custom-model")

    // Catalog efforts + legacy effort option + default option
    expect(html).toContain("Mặc định (CLI)")
    expect(html).toContain('value="custom-effort"')
    expect(html).toContain("custom-effort")
  })

  it("renders read-only permissions column and badges from profile permissions", () => {
    const profileWithPerms: EditableProfile = {
      id: "prof-perms",
      stage: "implementation",
      role: "developer",
      cli: "agy",
      model: "gemini-4-hydrogen-high",
      effort: "high",
      skills: ["shadcn"],
      permissions: {
        fs: "read_write",
        network: false,
      },
      enabled: true,
      version: 1,
    }

    const html = renderToString(
      <RoleAssignmentTable
        initialProfiles={[profileWithPerms]}
        projects={sampleProjects}
        locale="vi"
      />
    )

    // Column header
    expect(html).toContain("Quyền hạn")

    // Permission badges
    expect(html).toContain("fs: read_write")
    expect(html).toContain("network: false")
  })

  it("renders mobile stacked cards, overflow-x container, and sticky first column", () => {
    const html = renderToString(
      <RoleAssignmentTable
        initialProfiles={sampleProfilesNoConflict}
        projects={sampleProjects}
        locale="vi"
      />
    )

    expect(html).toContain("sm:hidden")
    expect(html).toContain("overflow-x-auto")
    expect(html).toContain("sticky left-0")
  })

  it("gives CLI, Model, and Effort columns enough min-width without page overflow and wraps header controls", () => {
    const html = renderToString(
      <RoleAssignmentTable
        initialProfiles={sampleProfilesNoConflict}
        projects={sampleProjects}
        locale="vi"
      />
    )

    expect(html).toContain("min-w-[1440px]")
    expect(html).toContain("min-w-[225px]")
    expect(html).toContain("min-w-[250px]")
    expect(html).toContain("min-w-[155px]")
    expect(html).toContain("min-w-[260px]")
    expect(html).toContain("min-w-[200px]")
    expect(html).toContain("min-w-[226px]")
    expect(html).toContain("min-w-[130px]")
    expect(html).toContain("flex-wrap")
    expect(html).toContain("whitespace-nowrap")
  })

  it("gives Skills column min-width 260px, wraps skill chips as whole items without mid-word breaks, and scrolls horizontally", () => {
    const profileWithLongSkills: EditableProfile = {
      id: "prof-skills",
      stage: "implementation",
      role: "developer",
      cli: "agy",
      model: "gemini-4-hydrogen-high",
      effort: "high",
      skills: ["api-design-principles", "supabase-postgres-best-practices"],
      permissions: {},
      enabled: true,
      version: 1,
    }

    const html = renderToString(
      <RoleAssignmentTable
        initialProfiles={[profileWithLongSkills]}
        projects={sampleProjects}
        locale="vi"
        skillScopes={{ "api-design-principles": "backend" }}
      />
    )

    expect(html).toContain("min-w-[260px]")
    expect(html).toContain("min-w-[236px]")
    expect(html).not.toContain("max-w-[200px]")
    expect(html).toContain("api-design-principles")
    expect(html).toContain("supabase-postgres-best-practices")
    expect(html).toContain("overflow-x-auto")
    expect(html).toMatch(/inline-flex items-center gap-1 whitespace-nowrap[^>]*><span>api-design-principles<\/span>/)
  })
})
