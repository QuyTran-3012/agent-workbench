import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import {
  ProjectSettingsForm,
  type ProjectData,
} from "./project-settings-form"

describe("ProjectSettingsForm Component", () => {
  const sampleProjects: ProjectData[] = [
    {
      id: "prj-1",
      key: "personal-workspace",
      name: "Personal Workspace",
      repoRoot: "D:\\Claude-storage",
      defaultBranch: "main",
      protectedBranches: ["main", "release"],
      concurrencyLimit: 1,
      deployConfig: { staging: ["docker", "compose", "up"] },
      version: 3,
    },
  ]

  it("renders correctly with existing project and displays version", () => {
    const html = renderToString(
      <ProjectSettingsForm initialProjects={sampleProjects} locale="vi" />
    )

    expect(html).toContain("Personal Workspace")
    expect(html).toContain("personal-workspace")
    expect(html).toContain("Version:")
    expect(html).toContain("3")
    expect(html).toContain("D:\\Claude-storage")
    expect(html).toContain("Lưu cấu hình")
  })

  it("renders in empty/new project mode when no initial projects given", () => {
    const html = renderToString(
      <ProjectSettingsForm initialProjects={[]} locale="vi" />
    )

    expect(html).toContain("Tạo dự án mới")
    expect(html).toContain("Đường dẫn gốc Git")
  })

  it("renders English locale correctly", () => {
    const html = renderToString(
      <ProjectSettingsForm initialProjects={sampleProjects} locale="en" />
    )

    expect(html).toContain("Select Project")
    expect(html).toContain("Save Settings")
  })
})
