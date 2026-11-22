import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { dictionaries } from "@/lib/i18n"

const path = vi.hoisted(() => ({ current: "/ai-office" }))
vi.mock("next/navigation", () => ({ usePathname: () => path.current }))

const { AiOfficeNav } = await import("./ai-office-nav")
const labels = dictionaries.vi.aiOffice.nav

function render(pathname: string) {
  path.current = pathname
  return renderToString(<AiOfficeNav labels={labels} />)
}

const current = (html: string) => [...html.matchAll(/aria-current="page"[^>]*>([^<]+)</g)].map((m) => m[1])

describe("AiOfficeNav", () => {
  it("marks only Overview on the root page and hides settings tabs", () => {
    const html = render("/ai-office")
    expect(current(html)).toEqual(["Tổng quan"])
    expect(html).toContain('href="/ai-office/work"')
    expect(html).not.toContain('href="/ai-office/settings/telegram"')
  })

  it("shows the settings row and marks Settings plus the sub-page", () => {
    expect(current(render("/ai-office/settings/roles"))).toEqual(["Cài đặt", "Vai trò"])
  })

  it("marks Batches tab when on the batches page", () => {
    const html = render("/ai-office/batches")
    expect(current(html)).toEqual(["Đợt crawl"])
    expect(html).toContain('href="/ai-office/batches"')
  })

  it("marks Jobs tab when on the jobs page", () => {
    const html = render("/ai-office/jobs")
    expect(current(html)).toEqual(["Jobs"])
    expect(html).toContain('href="/ai-office/jobs"')
  })
})
