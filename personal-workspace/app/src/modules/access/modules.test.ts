import { describe, expect, test } from "vitest"
import { Workflow } from "lucide-react"

import { navItems } from "@/lib/nav"
import {
  ADMIN_ROUTES,
  ALWAYS_ON,
  isToggleable,
  TOGGLEABLE,
} from "@/modules/access/modules"

describe("modules routing configuration", () => {
  test("ADMIN_ROUTES includes ai-office-clone and preserves ai-office", () => {
    expect(ADMIN_ROUTES).toContain("ai-office-clone")
    expect(ADMIN_ROUTES).toContain("ai-office")
    expect(ADMIN_ROUTES).toContain("user-management")
    expect(ADMIN_ROUTES).toContain("knowledge-graph")
  })

  test("TOGGLEABLE excludes ai-office-clone", () => {
    expect(TOGGLEABLE).not.toContain("ai-office-clone")
    expect(isToggleable("ai-office-clone")).toBe(false)
  })

  test("navItems positions ai-office-clone right after ai-office with Workflow icon", () => {
    const aiOfficeIndex = navItems.findIndex((item) => item.slug === "ai-office")
    const aiOfficeCloneIndex = navItems.findIndex(
      (item) => item.slug === "ai-office-clone"
    )

    expect(aiOfficeIndex).toBeGreaterThanOrEqual(0)
    expect(aiOfficeCloneIndex).toBe(aiOfficeIndex + 1)

    const cloneItem = navItems[aiOfficeCloneIndex]
    expect(cloneItem).toEqual({
      slug: "ai-office-clone",
      key: "aiOfficeClone",
      icon: Workflow,
    })
  })

  test("ALWAYS_ON remains minimal and does not include ai-office-clone", () => {
    expect(ALWAYS_ON).toEqual(["", "settings"])
    expect(ALWAYS_ON).not.toContain("ai-office-clone")
  })
})
