import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { ArtifactViewer } from "./artifact-viewer"

describe("ArtifactViewer Component", () => {
  it("renders artifact content, filename and sha256 prefix", () => {
    const sampleArtifact = {
      id: "art-1",
      path: "plans/PLAN-001/requirements.md",
      type: "text/markdown",
      sha256: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
      content: "# Requirements Document\n\n- Feature A\n- Feature B",
      sizeBytes: 45,
    }

    const html = renderToString(<ArtifactViewer artifact={sampleArtifact} />)

    expect(html).toContain("requirements.md")
    expect(html).toContain("abcdef123456")
    expect(html).toContain("# Requirements Document")
    expect(html).toContain("- Feature A")
  })

  it("renders null gracefully when no artifact is provided", () => {
    const html = renderToString(<ArtifactViewer artifact={null} />)
    expect(html).toBe("")
  })
})
