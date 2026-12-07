import { describe, expect, it } from "vitest"
import {
  countDiffChanges,
  decideFinalReviewMode,
  extractChangedFunctionNames,
  formatCallSitesMarkdown,
  hasChangesVerdict,
  MAX_DELTA_CHANGED_FILES,
  MAX_DELTA_CHANGED_LINES,
  parseReworkFilesJson,
} from "./review-delta"

describe("hasChangesVerdict", () => {
  it("returns true only when Verdict: changes is unambiguous", () => {
    expect(hasChangesVerdict("Verdict: changes\nFile: a.ts")).toBe(true)
    expect(hasChangesVerdict("  verdict:   CHANGES  ")).toBe(true)
    expect(hasChangesVerdict("Verdict: approve")).toBe(false)
    expect(hasChangesVerdict("Verdict: approve\nVerdict: changes")).toBe(false)
    expect(hasChangesVerdict("No verdict line")).toBe(false)
  })
})

describe("countDiffChanges", () => {
  it("counts added and removed lines without counting file headers", () => {
    const diff = [
      "diff --git a/src/a.ts b/src/a.ts",
      "index 111..222 100644",
      "--- a/src/a.ts",
      "+++ b/src/a.ts",
      "@@ -1,3 +1,4 @@ export function foo() {",
      " const x = 1",
      "-const y = 2",
      "+const y = 3",
      "+const z = 4",
      "\\ No newline at end of file",
      "diff --git a/src/b.md b/src/b.md",
      "--- a/src/b.md",
      "+++ b/src/b.md",
      "@@ -1,2 +1,2 @@",
      "--- old heading",
      "+++ new heading",
    ].join("\n")

    expect(countDiffChanges(diff)).toEqual({ changedLines: 5, fileCount: 2 })
  })

  it("returns zeros for empty diff", () => {
    expect(countDiffChanges("   \n")).toEqual({ changedLines: 0, fileCount: 0 })
  })
})

describe("extractChangedFunctionNames", () => {
  it("extracts function names from hunk headers and changed declaration lines", () => {
    const diff = [
      "diff --git a/src/a.ts b/src/a.ts",
      "--- a/src/a.ts",
      "+++ b/src/a.ts",
      "@@ -10,4 +10,5 @@ export async function handleLogin(req: Request) {",
      "   if (!req) return null",
      "+  return validateToken(req)",
      "@@ -40,2 +41,6 @@",
      "+export function buildSummary(items: string[]) {",
      "+  return items.join(',')",
      "+}",
      "+export const formatTotal = async (n: number) => String(n)",
      "+const helperArrow = x => x + 1",
      "-function removedHelper() {}",
    ].join("\n")

    expect(extractChangedFunctionNames(diff)).toEqual([
      "handleLogin",
      "buildSummary",
      "formatTotal",
      "helperArrow",
      "removedHelper",
    ])
  })

  it("ignores JS/TS control-flow keywords and deduplicates names", () => {
    const diff = [
      "@@ -1,2 +1,4 @@ if (ready) {",
      "+if (ok) return",
      "+for (const item of list) {}",
      "+export function myCheck() {}",
      "+export function myCheck() {}",
    ].join("\n")

    expect(extractChangedFunctionNames(diff)).toEqual(["myCheck"])
  })

  it("caps extracted function names", () => {
    const lines = Array.from({ length: 20 }, (_, i) => `+export function fn${i}() {}`).join("\n")
    expect(extractChangedFunctionNames(`@@ -1,1 +1,20 @@\n${lines}`, 5)).toHaveLength(5)
  })
})

describe("decideFinalReviewMode", () => {
  const smallDiff = [
    "diff --git a/src/a.ts b/src/a.ts",
    "--- a/src/a.ts",
    "+++ b/src/a.ts",
    "@@ -1,1 +1,2 @@",
    "+export function fixIt() { return 1 }",
  ].join("\n")

  it("selects delta mode only when selectiveRerunMode is on and all inputs fit thresholds", () => {
    const res = decideFinalReviewMode({
      selectiveRerunMode: "on",
      previousReviewText: "Verdict: changes\nFile: src/a.ts\nProblem: bug\nFix: fix\nType: code\nOwner: developer",
      reworkDiff: smallDiff,
      changedFiles: ["src/a.ts"],
    })
    expect(res).toEqual({
      mode: "delta",
      changedLines: 1,
      changedFilesCount: 1,
      functionNames: ["fixIt"],
    })
  })

  it("falls back to full in shadow and off modes", () => {
    for (const mode of ["shadow", "off"] as const) {
      expect(
        decideFinalReviewMode({
          selectiveRerunMode: mode,
          previousReviewText: "Verdict: changes",
          reworkDiff: smallDiff,
          changedFiles: ["src/a.ts"],
        })
      ).toEqual({ mode: "full", reason: "selective_rerun_disabled" })
    }
  })

  it("falls back to full when previous review is missing or approved", () => {
    expect(
      decideFinalReviewMode({
        selectiveRerunMode: "on",
        previousReviewText: null,
        reworkDiff: smallDiff,
        changedFiles: ["src/a.ts"],
      })
    ).toEqual({ mode: "full", reason: "no_previous_changes_review" })

    expect(
      decideFinalReviewMode({
        selectiveRerunMode: "on",
        previousReviewText: "Verdict: approve",
        reworkDiff: smallDiff,
        changedFiles: ["src/a.ts"],
      })
    ).toEqual({ mode: "full", reason: "no_previous_changes_review" })
  })

  it("falls back to full when rework diff or changedFiles is missing or truncated", () => {
    expect(
      decideFinalReviewMode({
        selectiveRerunMode: "on",
        previousReviewText: "Verdict: changes",
        reworkDiff: "",
        changedFiles: ["src/a.ts"],
      })
    ).toEqual({ mode: "full", reason: "missing_rework_diff" })

    expect(
      decideFinalReviewMode({
        selectiveRerunMode: "on",
        previousReviewText: "Verdict: changes",
        reworkDiff: "abc\n[truncated: diff exceeded 200 KB (225280 bytes total)]",
        changedFiles: ["src/a.ts"],
      })
    ).toEqual({ mode: "full", reason: "truncated_rework_diff" })

    expect(
      decideFinalReviewMode({
        selectiveRerunMode: "on",
        previousReviewText: "Verdict: changes",
        reworkDiff: smallDiff,
        changedFiles: [],
      })
    ).toEqual({ mode: "full", reason: "missing_changed_files" })
  })

  it("falls back to full when changed files > 5 or changed lines > 200 (and keeps boundary inclusive)", () => {
    expect(
      decideFinalReviewMode({
        selectiveRerunMode: "on",
        previousReviewText: "Verdict: changes",
        reworkDiff: smallDiff,
        changedFiles: ["1", "2", "3", "4", "5"],
      }).mode
    ).toBe("delta")

    expect(
      decideFinalReviewMode({
        selectiveRerunMode: "on",
        previousReviewText: "Verdict: changes",
        reworkDiff: smallDiff,
        changedFiles: Array.from({ length: MAX_DELTA_CHANGED_FILES + 1 }, (_, i) => `f${i}.ts`),
      })
    ).toEqual({ mode: "full", reason: "too_many_files" })

    const exact200 = ["@@ -1,1 +1,200 @@", ...Array.from({ length: MAX_DELTA_CHANGED_LINES }, (_, i) => `+line ${i}`)].join("\n")
    expect(
      decideFinalReviewMode({
        selectiveRerunMode: "on",
        previousReviewText: "Verdict: changes",
        reworkDiff: exact200,
        changedFiles: ["src/a.ts"],
      }).mode
    ).toBe("delta")

    const over200 = `${exact200}\n+line extra`
    expect(
      decideFinalReviewMode({
        selectiveRerunMode: "on",
        previousReviewText: "Verdict: changes",
        reworkDiff: over200,
        changedFiles: ["src/a.ts"],
      })
    ).toEqual({ mode: "full", reason: "too_many_changed_lines" })
  })
})

describe("parseReworkFilesJson & formatCallSitesMarkdown", () => {
  it("parses valid rework-files.json and rejects invalid shapes", () => {
    expect(parseReworkFilesJson(JSON.stringify({ changedFiles: ["a.ts", "b.ts"] }))).toEqual(["a.ts", "b.ts"])
    expect(parseReworkFilesJson("{}")).toBeNull()
    expect(parseReworkFilesJson("not json")).toBeNull()
  })

  it("formats call sites and caps lines and bytes", () => {
    expect(formatCallSitesMarkdown([{ name: "foo", matches: [] }])).toContain("No call sites found")

    const md = formatCallSitesMarkdown(
      [
        { name: "foo", matches: ["src/x.ts:1:foo()", "src/y.ts:2:foo()"] },
        { name: "bar", matches: ["src/z.ts:3:bar()"] },
      ],
      { maxLines: 2 }
    )
    expect(md).toContain("## `foo`")
    expect(md).toContain("src/x.ts:1:foo()")
    expect(md).toContain("Truncated at 2 call-site lines")
    expect(md).not.toContain("src/z.ts:3:bar()")
  })
})
