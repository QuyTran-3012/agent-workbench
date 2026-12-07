import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { dictionaries } from "@/lib/i18n"

const path = vi.hoisted(() => ({ current: "/operations/services" }))
vi.mock("next/navigation", () => ({ usePathname: () => path.current }))

const { OperationsNav } = await import("./operations-nav")
const labels = dictionaries.vi.operations.nav

function render(pathname: string) {
  path.current = pathname
  return renderToString(<OperationsNav labels={labels} />)
}

const current = (html: string) => [...html.matchAll(/aria-current="page"[^>]*>([^<]+)</g)].map((m) => m[1])

describe("OperationsNav", () => {
  it("marks Services tab when on /operations/services", () => {
    const html = render("/operations/services")
    expect(current(html)).toEqual(["Dịch vụ"])
    expect(html).toContain('href="/operations/services"')
    expect(html).toContain('href="/operations/jobs"')
  })

  it("marks Jobs tab when on /operations/jobs", () => {
    const html = render("/operations/jobs")
    expect(current(html)).toEqual(["Jobs"])
    expect(html).toContain('href="/operations/jobs"')
  })

  it("marks tab when on subpath", () => {
    expect(current(render("/operations/services/details"))).toEqual(["Dịch vụ"])
    expect(current(render("/operations/jobs/123"))).toEqual(["Jobs"])
  })
})
