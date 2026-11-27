import { describe, expect, it } from "vitest"
import { buildCommand } from "./commands"
import { getService, isActionAllowed } from "./registry"
import { buildStatusRows, parseContainerInspect } from "./status"

describe("standalone container services (Mekong)", () => {
  it("registers the Mekong app and database containers", () => {
    expect(getService("mekong-app")).toMatchObject({ kind: "container", unit: "mekong-contractors-app", port: 3200 })
    expect(getService("mekong-db")).toMatchObject({ kind: "container", unit: "mekong-contractors-db-db-1", port: 5434 })
  })

  it("never lets the database container be stopped from here", () => {
    expect(isActionAllowed("mekong-db", "stop")).toBe(false)
    expect(isActionAllowed("mekong-db", "start")).toBe(false)
    expect(isActionAllowed("mekong-db", "restart")).toBe(true)
    expect(isActionAllowed("mekong-app", "stop")).toBe(true)
  })

  it("builds plain docker commands by container name", () => {
    const app = getService("mekong-app")!
    expect(buildCommand(app, "restart")).toEqual({ file: "docker", args: ["restart", "mekong-contractors-app"] })
    expect(buildCommand(app, "stop")).toEqual({ file: "docker", args: ["stop", "mekong-contractors-app"] })
    expect(buildCommand(app, "start")).toEqual({ file: "docker", args: ["start", "mekong-contractors-app"] })
    expect(buildCommand(app, "logs", 500)).toEqual({ file: "docker", args: ["logs", "--tail", "500", "mekong-contractors-app"] })
  })

  it("rejects an action the service does not allow", () => {
    expect(() => buildCommand(getService("mekong-db")!, "stop")).toThrow(/not allowed/)
  })

  it("reads container status by name and reports a missing container as not created", () => {
    const json = JSON.stringify([
      { Name: "/mekong-contractors-app", Config: { Labels: {} }, State: { Status: "running", StartedAt: "2026-11-27T04:30:00Z" }, RestartCount: 0 },
    ])
    const containers = parseContainerInspect(json, new Date())
    expect(containers.get("mekong-contractors-app")?.state).toBe("running")

    const rows = buildStatusRows(new Map(), new Map(), containers)
    expect(rows.get("mekong-app")?.state).toBe("running")
    expect(rows.get("mekong-db")).toMatchObject({ state: "unknown", detail: "not created" })
  })

  it("returns nothing for invalid inspect output", () => {
    expect(parseContainerInspect("not json", new Date()).size).toBe(0)
  })
})
