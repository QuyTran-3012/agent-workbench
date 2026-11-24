import { describe, it, expect } from "vitest"
import { parseHumanFindings } from "./human-decision"

const review = `Verdict: changes

## SEC-A01 · npm runs dependency scripts
File: mekong-contractors/app/package.json
Problem: hook runs too late.
Fix: Add \`mekong-contractors/app/.npmrc\` with ignore-scripts=true.
Owner: human

## Q-02 · typo
File: a.ts
Problem: typo
Fix: rename
Owner: developer
`

describe("parseHumanFindings", () => {
  it("keeps only Owner: human findings and guesses new files from Fix", () => {
    const [f, ...rest] = parseHumanFindings(review, ["mekong-contractors/app/package.json"])
    expect(rest).toHaveLength(0)
    expect(f.title).toContain("SEC-A01")
    expect(f.scopeFiles).toEqual(["mekong-contractors/app/.npmrc"])
  })
  it("prefers explicit Scope: lines and drops files already approved", () => {
    const text = review.replace("Owner: human", "Scope: x/y.ts, a/b.ts\nOwner: human")
    expect(parseHumanFindings(text, ["a/b.ts"])[0].scopeFiles).toEqual(["x/y.ts"])
  })
})
