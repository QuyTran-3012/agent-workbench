import { describe, expect, it } from "vitest"
import { projectRelativeAppDir } from "./task-execution"

describe("projectRelativeAppDir", () => {
  it("strips the project prefix from a repo-root path", () => {
    expect(projectRelativeAppDir("mekong-contractors/", "mekong-contractors/app")).toBe("app")
    expect(projectRelativeAppDir("mekong-contractors/", "./mekong-contractors/app/")).toBe("app")
  })
  it("maps the project folder itself to '.'", () => {
    expect(projectRelativeAppDir("mekong-contractors/", "mekong-contractors")).toBe(".")
  })
  it("keeps project-relative paths unchanged", () => {
    expect(projectRelativeAppDir("mekong-contractors/", "app")).toBe("app")
    expect(projectRelativeAppDir("personal-workspace/", "app")).toBe("app")
  })
  it("does not strip a lookalike prefix", () => {
    expect(projectRelativeAppDir("mekong/", "mekong-contractors/app")).toBe("mekong-contractors/app")
  })
  it("leaves paths alone when the project is the repo root", () => {
    expect(projectRelativeAppDir("", "app")).toBe("app")
    expect(projectRelativeAppDir("", ".")).toBe(".")
  })
})
