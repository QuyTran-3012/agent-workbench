import { describe, expect, test } from "vitest"
import { Activity, Workflow } from "lucide-react"

import { navItems } from "@/lib/nav"
import {
  ADMIN_ROUTES,
  ALWAYS_ON,
  isToggleable,
  TOGGLEABLE,
} from "@/modules/access/modules"

describe("modules routing configuration", () => {
  test("ADMIN_ROUTES includes ai-office and operations", () => {
    expect(ADMIN_ROUTES).toContain("ai-office")
    expect(ADMIN_ROUTES).toContain("operations")
    expect(ADMIN_ROUTES).toContain("user-management")
    expect(ADMIN_ROUTES).toContain("knowledge-graph")
  })

  test("TOGGLEABLE excludes ai-office and operations", () => {
    expect(TOGGLEABLE).not.toContain("ai-office")
    expect(isToggleable("ai-office")).toBe(false)
    expect(TOGGLEABLE).not.toContain("operations")
    expect(isToggleable("operations")).toBe(false)
  })

  test("navItems includes ai-office with Workflow icon", () => {
    const aiOfficeIndex = navItems.findIndex(
      (item) => item.slug === "ai-office"
    )

    expect(aiOfficeIndex).toBeGreaterThanOrEqual(0)

    const item = navItems[aiOfficeIndex]
    expect(item).toEqual({
      slug: "ai-office",
      key: "aiOffice",
      icon: Workflow,
    })
  })

  test("navItems includes operations with Activity icon right after ai-office", () => {
    const aiOfficeIndex = navItems.findIndex(
      (item) => item.slug === "ai-office"
    )
    const operationsIndex = navItems.findIndex(
      (item) => item.slug === "operations"
    )

    expect(operationsIndex).toBe(aiOfficeIndex + 1)

    const item = navItems[operationsIndex]
    expect(item).toEqual({
      slug: "operations",
      key: "operations",
      icon: Activity,
    })
  })

  test("ALWAYS_ON remains minimal and does not include ai-office or operations", () => {
    expect(ALWAYS_ON).toEqual(["", "settings"])
    expect(ALWAYS_ON).not.toContain("ai-office")
    expect(ALWAYS_ON).not.toContain("operations")
  })
})
