import React from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, test, vi } from "vitest"

const navMocks = vi.hoisted(() => ({
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    replace: vi.fn(),
  })),
  usePathname: vi.fn(() => "/knowledge-graph"),
  useSearchParams: vi.fn(() => new URLSearchParams()),
}))

vi.mock("next/navigation", () => ({
  useRouter: navMocks.useRouter,
  usePathname: navMocks.usePathname,
  useSearchParams: navMocks.useSearchParams,
}))

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "light", resolvedTheme: "light" }),
}))

import type { KnowledgeGraphViewId } from "@/lib/knowledge-graph-views"
import { KnowledgeGraphTabs } from "./knowledge-graph-tabs"

const allAvailable: Record<KnowledgeGraphViewId, boolean> = {
  graph: true,
  "arch-context": true,
  "arch-container": true,
  "erd-access": true,
  "erd-prompts": true,
  "erd-studio": true,
  "erd-tasks": true,
  "lifecycle-studio-job": true,
  "lifecycle-studio-video": true,
  "lifecycle-task": true,
  "seq-crawl-sse": true,
  "seq-create-video": true,
}

describe("KnowledgeGraphTabs Selector UI component", () => {
  test("renders selector with all 12 options in Vietnamese", () => {
    navMocks.useSearchParams.mockReturnValue(new URLSearchParams())

    const html = renderToString(
      <KnowledgeGraphTabs
        locale="vi"
        availability={allAvailable}
      />
    )

    expect(html).toContain('id="kg-view-selector"')
    expect(html).toContain("Đồ thị code")
    expect(html).toContain("Tổng quan hệ thống")
    expect(html).toContain("Thành phần hệ thống")
    expect(html).toContain("Dữ liệu &amp; phân quyền")
    expect(html).toContain("Dữ liệu Prompt")
    expect(html).toContain("Dữ liệu Studio")
    expect(html).toContain("Dữ liệu Tasks")
    expect(html).toContain("Vòng đời job Studio")
    expect(html).toContain("Vòng đời video Studio")
    expect(html).toContain("Vòng đời task")
    expect(html).toContain("Luồng crawl &amp; SSE")
    expect(html).toContain("Luồng tạo video")

    // 12 options rendered
    const optionMatches = html.match(/<option /g)
    expect(optionMatches?.length).toBe(12)
  })

  test("renders selector with all 12 options in English when locale is en", () => {
    navMocks.useSearchParams.mockReturnValue(new URLSearchParams())

    const html = renderToString(
      <KnowledgeGraphTabs
        locale="en"
        availability={allAvailable}
      />
    )

    expect(html).toContain("Code graph")
    expect(html).toContain("System context")
    expect(html).toContain("System containers")
    expect(html).toContain("Access &amp; permissions")
    expect(html).toContain("Prompt data")
    expect(html).toContain("Studio data")
    expect(html).toContain("Tasks data")
    expect(html).toContain("Studio job lifecycle")
    expect(html).toContain("Studio video lifecycle")
    expect(html).toContain("Task lifecycle")
    expect(html).toContain("Crawl &amp; SSE flow")
    expect(html).toContain("Video creation flow")
  })

  test("marks active view according to ?view query parameter", () => {
    navMocks.useSearchParams.mockReturnValue(
      new URLSearchParams({ view: "arch-context" })
    )

    const html = renderToString(
      <KnowledgeGraphTabs
        locale="vi"
        availability={allAvailable}
      />
    )

    // Option arch-context is selected in select value
    expect(html).toContain('value="arch-context"')
    expect(html).toContain('id="kg-panel-arch-context"')
  })

  test("falls back to default 'graph' view when view parameter is invalid", () => {
    navMocks.useSearchParams.mockReturnValue(
      new URLSearchParams({ view: "../malicious/path" })
    )

    const html = renderToString(
      <KnowledgeGraphTabs
        locale="vi"
        availability={allAvailable}
      />
    )

    expect(html).toContain('id="kg-panel-graph"')
  })

  test("displays unavailable state when selected view is marked unavailable", () => {
    const customAvailability = {
      ...allAvailable,
      graph: false,
      "arch-context": true,
    }

    navMocks.useSearchParams.mockReturnValue(new URLSearchParams())

    const html = renderToString(
      <KnowledgeGraphTabs
        locale="vi"
        availability={customAvailability}
      />
    )

    // Graph is unavailable: should display unavailable message, no iframe
    expect(html).toContain("Chưa có sơ đồ để hiển thị")
    expect(html).not.toContain("<iframe")
    // Option label shows (chưa có)
    expect(html).toContain("Đồ thị code (chưa có)")
  })

  test("unavailable graph does not block viewing other available diagrams", () => {
    const customAvailability = {
      ...allAvailable,
      graph: false,
      "arch-context": true,
    }

    navMocks.useSearchParams.mockReturnValue(
      new URLSearchParams({ view: "arch-context" })
    )

    const html = renderToString(
      <KnowledgeGraphTabs
        locale="vi"
        availability={customAvailability}
      />
    )

    // arch-context is available: should not show unavailable message
    expect(html).not.toContain("Chưa có sơ đồ để hiển thị")
    expect(html).toContain('id="kg-panel-arch-context"')
  })
})
