import { describe, expect, test } from "vitest"

import { canAccess } from "@/modules/access/can-access"
import {
  ADMIN_ROUTES,
  ALWAYS_ON,
  isToggleable,
  TOGGLEABLE,
} from "@/modules/access/modules"

describe("module access", () => {
  test("new users can open only Today and Settings", () => {
    const user = { role: "user", modules: [] }
    expect(ALWAYS_ON).toEqual(["", "settings"])
    expect(canAccess(user, "")).toBe(true)
    expect(canAccess(user, "settings")).toBe(true)
    for (const slug of TOGGLEABLE) expect(canAccess(user, slug)).toBe(false)
    expect(canAccess(user, "user-management")).toBe(false)
    expect(canAccess(user, "knowledge-graph")).toBe(false)
    expect(canAccess(user, "ai-office")).toBe(false)
    expect(canAccess(user, "operations")).toBe(false)
  })

  test("a user can open precisely the enabled optional modules", () => {
    expect(canAccess({ role: "user", modules: ["youtube"] }, "youtube")).toBe(
      true
    )
    expect(canAccess({ role: "user", modules: ["youtube"] }, "ai-studio")).toBe(
      false
    )
  })

  test("admin can open every registered route, including user management", () => {
    for (const slug of [...ALWAYS_ON, ...TOGGLEABLE, ...ADMIN_ROUTES]) {
      expect(canAccess({ role: "admin", modules: [] }, slug)).toBe(true)
    }
  })

  test("unregistered routes and injected permissions do not grant access", () => {
    expect(canAccess({ role: "admin", modules: [] }, "unknown")).toBe(false)
    expect(canAccess({ role: "user", modules: ["unknown"] }, "unknown")).toBe(
      false
    )
    expect(
      canAccess(
        { role: "user", modules: ["user-management"] },
        "user-management"
      )
    ).toBe(false)
    expect(
      canAccess({ role: "unexpected", modules: ["youtube"] }, "youtube")
    ).toBe(false)
  })

  test("only implemented optional modules can be assigned", () => {
    expect([...TOGGLEABLE].sort()).toEqual([
      "engineering-studio",
      "resources",
      "roadmap",
      "tasks",
      "youtube",
    ])
    for (const slug of TOGGLEABLE) expect(isToggleable(slug)).toBe(true)
    for (const slug of [
      "",
      "settings",
      "admin",
      "user-management",
      "knowledge-graph",
      "ai-office",
      "operations",
      "ai-engineer",
      "ai-studio",
      "calendar",
      "unknown",
    ]) {
      expect(isToggleable(slug)).toBe(false)
    }
  })

  test("roadmap module obeys user module assignment and admin override", () => {
    expect(canAccess({ role: "user", modules: [] }, "roadmap")).toBe(false)
    expect(canAccess({ role: "user", modules: ["roadmap"] }, "roadmap")).toBe(true)
    expect(canAccess({ role: "admin", modules: [] }, "roadmap")).toBe(true)
  })

  test("tasks module obeys user module assignment and admin override", () => {
    expect(canAccess({ role: "user", modules: [] }, "tasks")).toBe(false)
    expect(canAccess({ role: "user", modules: ["tasks"] }, "tasks")).toBe(true)
    expect(canAccess({ role: "admin", modules: [] }, "tasks")).toBe(true)
  })

  test("a stored module flag cannot grant Knowledge Graph to a regular user", () => {
    expect(
      canAccess(
        { role: "user", modules: ["knowledge-graph"] },
        "knowledge-graph"
      )
    ).toBe(false)
  })

  test("a stored module flag cannot grant AI Office to a regular user", () => {
    expect(
      canAccess(
        { role: "user", modules: ["ai-office"] },
        "ai-office"
      )
    ).toBe(false)
  })

  test("a stored module flag cannot grant Operations to a regular user", () => {
    expect(
      canAccess(
        { role: "user", modules: ["operations"] },
        "operations"
      )
    ).toBe(false)
  })
})
