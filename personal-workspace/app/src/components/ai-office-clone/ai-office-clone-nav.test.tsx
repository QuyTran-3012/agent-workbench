import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { dictionaries } from "@/lib/i18n"

const path = vi.hoisted(() => ({ current: "/ai-office-clone" }))
vi.mock("next/navigation", () => ({ usePathname: () => path.current }))

const { AiOfficeCloneNav } = await import("./ai-office-clone-nav")
const labels = dictionaries.vi.aiOfficeClone.nav

function render(pathname: string) {
  path.current = pathname
  return renderToString(<AiOfficeCloneNav labels={labels} />)
}

const current = (html: string) => [...html.matchAll(/aria-current="page"[^>]*>([^<]+)</g)].map((m) => m[1])

describe("AiOfficeCloneNav", () => {
  it("marks only Overview on the root page and hides settings tabs", () => {
    const html = render("/ai-office-clone")
    expect(current(html)).toEqual(["Tổng quan"])
    expect(html).toContain('href="/ai-office-clone/work"')
    expect(html).not.toContain('href="/ai-office-clone/settings/telegram"')
  })

  it("shows the settings row and marks Settings plus the sub-page", () => {
    expect(current(render("/ai-office-clone/settings/roles"))).toEqual(["Cài đặt", "Vai trò"])
  })
})
