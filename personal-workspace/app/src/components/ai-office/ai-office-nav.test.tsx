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
  it("renders exactly five links on the main tab row and none of runtime/jobs/batches", () => {
    const html = render("/ai-office")
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
    expect(hrefs).toHaveLength(5)
    expect(hrefs).toEqual([
      "/ai-office",
      "/ai-office/work",
      "/ai-office/releases",
      "/ai-office/audit",
      "/ai-office/settings/projects",
    ])
    expect(html).not.toContain("/ai-office/runtime")
    expect(html).not.toContain("/ai-office/jobs")
    expect(html).not.toContain("/ai-office/batches")
  })

  it("marks only Overview on the root page and hides settings tabs", () => {
    const html = render("/ai-office")
    expect(current(html)).toEqual(["Tổng quan"])
    expect(html).toContain('href="/ai-office/work"')
    expect(html).not.toContain('href="/ai-office/settings/telegram"')
  })

  it("shows the settings row with group labels and seven tabs in the right groups", () => {
    const html = render("/ai-office/settings/roles")

    expect(html).toContain(labels.settingsGroups.agents)
    expect(html).toContain(labels.settingsGroups.connections)

    const [, settingsHtml] = html.split(`aria-label="${labels.settings}"`)
    expect(settingsHtml).toBeDefined()

    const agentsIdx = settingsHtml.indexOf(labels.settingsGroups.agents)
    const connectionsIdx = settingsHtml.indexOf(labels.settingsGroups.connections)
    expect(agentsIdx).toBeGreaterThan(-1)
    expect(connectionsIdx).toBeGreaterThan(agentsIdx)

    const rolesIdx = settingsHtml.indexOf('href="/ai-office/settings/roles"')
    const clisIdx = settingsHtml.indexOf('href="/ai-office/settings/clis"')
    const skillsIdx = settingsHtml.indexOf('href="/ai-office/settings/skills"')
    const rulesIdx = settingsHtml.indexOf('href="/ai-office/settings/rules"')
    const workflowsIdx = settingsHtml.indexOf('href="/ai-office/settings/workflows"')
    const projectsIdx = settingsHtml.indexOf('href="/ai-office/settings/projects"')
    const telegramIdx = settingsHtml.indexOf('href="/ai-office/settings/telegram"')

    expect(rolesIdx).toBeGreaterThan(agentsIdx)
    expect(clisIdx).toBeGreaterThan(agentsIdx)
    expect(skillsIdx).toBeGreaterThan(agentsIdx)
    expect(rulesIdx).toBeGreaterThan(agentsIdx)
    expect(workflowsIdx).toBeGreaterThan(agentsIdx)

    expect(rolesIdx).toBeLessThan(connectionsIdx)
    expect(clisIdx).toBeLessThan(connectionsIdx)
    expect(skillsIdx).toBeLessThan(connectionsIdx)
    expect(rulesIdx).toBeLessThan(connectionsIdx)
    expect(workflowsIdx).toBeLessThan(connectionsIdx)

    expect(projectsIdx).toBeGreaterThan(connectionsIdx)
    expect(telegramIdx).toBeGreaterThan(connectionsIdx)

    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
    expect(hrefs).toHaveLength(12)
  })

  it("marks active tabs correctly across main and settings pages", () => {
    expect(current(render("/ai-office"))).toEqual(["Tổng quan"])
    expect(current(render("/ai-office/work"))).toEqual(["Công việc"])
    expect(current(render("/ai-office/releases"))).toEqual(["Release"])
    expect(current(render("/ai-office/audit"))).toEqual(["Audit"])
    expect(current(render("/ai-office/settings/projects"))).toEqual(["Cài đặt", "Dự án"])
    expect(current(render("/ai-office/settings/roles"))).toEqual(["Cài đặt", "Vai trò"])
    expect(current(render("/ai-office/settings/telegram"))).toEqual(["Cài đặt", "Telegram"])
  })

  it("renders horizontally scrollable tab bar with edge fade cues and non-shrinking tabs", () => {
    const html = render("/ai-office/settings/projects")
    expect(html).toContain("overflow-x-auto")
    expect(html).toContain('data-scroll-cue="left"')
    expect(html).toContain('data-scroll-cue="right"')
    expect(html).toContain("shrink-0")
    expect(html).toContain("Cài đặt")
  })
})
