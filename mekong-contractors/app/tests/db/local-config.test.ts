import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { loadLocalTestDbConfig } from "./target"

describe("loadLocalTestDbConfig (TASK-102)", () => {
  const keys = ["DATABASE_URL_TEST", "DATABASE_PROVISION_METADATA", "DATABASE_DUMP_PATH"]
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]))
  afterEach(() => {
    for (const k of keys) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k])
  })

  const homeWith = (config: object) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "mekong-home-"))
    fs.mkdirSync(path.join(home, ".config", "mekong-contractors"), { recursive: true })
    fs.writeFileSync(path.join(home, ".config", "mekong-contractors", "test-db.json"), JSON.stringify(config))
    return home
  }

  it("fills missing variables and stringifies objects", () => {
    for (const k of keys) delete process.env[k]
    const home = homeWith({ DATABASE_URL_TEST: "postgresql://u:p@127.0.0.1:5433/t", DATABASE_PROVISION_METADATA: { confirmed: true } })
    expect(loadLocalTestDbConfig(home)).toEqual(["DATABASE_URL_TEST", "DATABASE_PROVISION_METADATA"])
    expect(JSON.parse(process.env.DATABASE_PROVISION_METADATA!)).toEqual({ confirmed: true })
  })

  it("never overrides a variable that is already set", () => {
    process.env.DATABASE_URL_TEST = "postgresql://keep@127.0.0.1:5433/keep"
    const home = homeWith({ DATABASE_URL_TEST: "postgresql://other@127.0.0.1:5433/other" })
    expect(loadLocalTestDbConfig(home)).toEqual([])
    expect(process.env.DATABASE_URL_TEST).toContain("keep")
  })

  it("returns nothing when the file does not exist", () => {
    expect(loadLocalTestDbConfig(fs.mkdtempSync(path.join(os.tmpdir(), "mekong-empty-")))).toEqual([])
  })
})
