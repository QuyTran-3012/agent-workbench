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
      model: "gemini-3.8-flash-high",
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
      model: "gemini-3.8-flash-high",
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
})
