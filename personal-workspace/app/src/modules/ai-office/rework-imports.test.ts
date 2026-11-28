import { afterEach, beforeEach, describe, expect, it } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { scanUiImporters } from "./rework-imports"

let tmp: string

function writeFixture(relPath: string, content: string): void {
  const full = path.join(tmp, relPath)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, content, "utf8")
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-imports-"))
})

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe("scanUiImporters", () => {
  it("resolves relative, @/ alias, transitive, re-export, and dynamic imports", async () => {
    writeFixture(
      "app/tsconfig.json",
      JSON.stringify({
        compilerOptions: {
          paths: {
            "@/*": ["./src/*"],
          },
        },
      })
    )
    writeFixture(
      "app/src/components/Page.tsx",
      `
      import React from "react"
      import { formatPrice } from "@/lib/format"
      import { Card } from "./Card"
      import "./styles.css"
      const LazyModal = () => import("../modals/Modal")
      export { LazyModal, formatPrice, Card }
      `
    )
    writeFixture("app/src/components/styles.css", "body { color: black; }")
    writeFixture(
      "app/src/components/Card.tsx",
      `export { badgeClass } from "../lib/badge"`
    )
    writeFixture("app/src/lib/badge.ts", `export const badgeClass = "badge"`)
    writeFixture(
      "app/src/lib/format.ts",
      `
      import { round } from "./math"
      export const formatPrice = (n: number) => String(round(n))
      `
    )
    writeFixture("app/src/lib/math/index.ts", `export const round = (n: number) => Math.round(n)`)
    writeFixture("app/src/modals/Modal.tsx", `import { portalId } from "./modal-helper"\nexport const Modal = () => portalId`)
    writeFixture("app/src/modals/modal-helper.ts", `export const portalId = "modal-root"`)
    writeFixture(
      "app/src/server/jobs.ts",
      `
      const db = require("./db")
      export const runJob = () => db
      `
    )
    writeFixture("app/src/server/db.ts", `export const query = () => 1`)

    const scan = await scanUiImporters(tmp)
    expect(scan.unknownReason).toBeUndefined()
    expect(scan.uiImporters("app/src/lib/format.ts")).toBe(true)
    expect(scan.uiImporters("app/src/lib/math/index.ts")).toBe(true)
    expect(scan.uiImporters("app/src/lib/badge.ts")).toBe(true)
    expect(scan.uiImporters("app/src/modals/modal-helper.ts")).toBe(true)
    expect(scan.uiImporters("app/src/server/jobs.ts")).toBe(false)
    expect(scan.uiImporters("app/src/server/db.ts")).toBe(false)
  })

  it("returns unknown when a .tsx/.jsx file has an unresolvable non-package import", async () => {
    writeFixture(
      "src/components/Broken.tsx",
      `import { nope } from "./missing-file"\nexport const Broken = () => nope`
    )
    writeFixture("src/server/ok.ts", `export const ok = true`)

    const scan = await scanUiImporters(tmp)
    expect(scan.unknownReason).toContain("unresolved_ui_import")
    expect(scan.uiImporters("src/server/ok.ts")).toBe("unknown")
  })

  it("ignores commented-out imports in .tsx files", async () => {
    writeFixture(
      "src/components/Clean.tsx",
      `
      // import { nope } from "./does-not-exist"
      /* import "./also-missing" */
      export const Clean = () => null
      `
    )
    writeFixture("src/server/ok.ts", `export const ok = true`)

    const scan = await scanUiImporters(tmp)
    expect(scan.unknownReason).toBeUndefined()
    expect(scan.uiImporters("src/server/ok.ts")).toBe(false)
  })

  it("returns unknown when file count exceeds cap", async () => {
    writeFixture("src/a.ts", "export const a = 1")
    writeFixture("src/b.ts", "export const b = 2")
    writeFixture("src/c.ts", "export const c = 3")

    const scan = await scanUiImporters(tmp, { maxFiles: 2 })
    expect(scan.unknownReason).toContain("file_cap_exceeded")
    expect(scan.uiImporters("src/a.ts")).toBe("unknown")
  })

  it("returns unknown when scan root does not exist", async () => {
    const scan = await scanUiImporters(path.join(tmp, "nonexistent"))
    expect(scan.unknownReason).toContain("walk_failed")
    expect(scan.uiImporters("src/a.ts")).toBe("unknown")
  })

  it("skips node_modules, .next, dist, build, and generated directories", async () => {
    writeFixture("node_modules/pkg/index.tsx", `import "../../src/secret"`)
    writeFixture(".next/types/foo.tsx", `import "../../src/secret"`)
    writeFixture("dist/out.jsx", `import "../src/secret"`)
    writeFixture("src/generated/client.tsx", `import "../secret"`)
    writeFixture("src/secret.ts", `export const s = 1`)

    const scan = await scanUiImporters(tmp)
    expect(scan.fileCount).toBe(1)
    expect(scan.uiImporters("src/secret.ts")).toBe(false)
  })
})
