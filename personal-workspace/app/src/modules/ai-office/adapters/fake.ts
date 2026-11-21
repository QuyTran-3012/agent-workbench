import "server-only"

import fsp from "node:fs/promises"
import path from "node:path"
import { assertSafeArtifactPath, computeSha256 } from "../artifacts"
import type { StageRunner } from "./types"

export interface FakeStageStep {
  exitCode: number
  writeFiles: Record<string, string>
  handoff?: object
  delayMs?: number
}

/** Scripted StageRunner keyed by stage; steps are consumed in order (last repeats). No process is spawned. */
export function createFakeStageRunner(script: Record<string, FakeStageStep[]>): StageRunner {
  const used: Record<string, number> = {}
  return async (req) => {
    const steps = script[req.stage]
    if (!steps?.length) throw new Error(`No fake step scripted for stage '${req.stage}'`)
    const step = steps[Math.min(used[req.stage] ?? 0, steps.length - 1)]
    used[req.stage] = (used[req.stage] ?? 0) + 1
    if (step.delayMs) await new Promise((r) => setTimeout(r, step.delayMs))
    await fsp.mkdir(req.outputDir, { recursive: true })
    const files = { ...step.writeFiles }
    if (step.handoff) files["handoff.json"] = JSON.stringify(step.handoff)
    for (const [rel, content] of Object.entries(files)) {
      const target = assertSafeArtifactPath(req.outputDir, rel)
      await fsp.mkdir(path.dirname(target), { recursive: true })
      await fsp.writeFile(target, content)
    }
    return { exitCode: step.exitCode, timedOut: false, stdoutTail: "" }
  }
}

/** Step whose handoff.json declares (with real hashes) every file it writes. */
export function fakeHandoffStep(
  files: Record<string, string>,
  roles: { from: string; to: string } = { from: "fake", to: "fake" }
): FakeStageStep {
  return {
    exitCode: 0,
    writeFiles: files,
    handoff: {
      fromRole: roles.from,
      toRole: roles.to,
      claimedChecks: {},
      artifacts: Object.entries(files).map(([p, c]) => ({ path: p, type: "file", sha256: computeSha256(c) })),
    },
  }
}

/** Happy path for the five execution stages; no process is spawned. */
export const DEFAULT_FAKE_SCRIPT: Record<string, FakeStageStep[]> = {
  "ui-design": [
    fakeHandoffStep(
      {
        "ux-spec.md": "# Fake UX Spec\n\nUser flows and states.",
        "design-spec.md": "# Fake Design Spec\n\nLayouts and components.",
        "tokens.json": '{\n  "colors": { "primary": "#000" }\n}',
        "component-spec.md": "# Fake Component Spec\n\nVariants and states.",
      },
      { from: "ui-designer", to: "design-validator" }
    ),
  ],
  implementation: [
    fakeHandoffStep({ "implementation.md": "fake implementation", "changed-files.json": "[]" }, { from: "developer", to: "qa-engineer" }),
  ],
  verification: [fakeHandoffStep({ "test-report.json": '{"passed":3,"failed":0}' }, { from: "qa-engineer", to: "auditor" })],
  security: [fakeHandoffStep({ "security-report.md": "no findings" }, { from: "auditor", to: "git-manager" })],
  git: [fakeHandoffStep({ "commit-message.md": "feat: fake change" }, { from: "git-manager", to: "release-reviewer" })],
  "final-review": [fakeHandoffStep({ "final-review.md": "Verdict: approve" }, { from: "release-reviewer", to: "developer" })],
}
