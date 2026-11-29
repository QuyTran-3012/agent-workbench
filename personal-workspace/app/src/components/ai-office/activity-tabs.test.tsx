import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { ActivityTabs, formatRelativeTimeVi } from "./activity-tabs"
import type { EventRecord } from "@/modules/ai-office/types"
import { dictionaries } from "@/lib/i18n"

const edgeLabels = {
  idle: "Chờ",
  transferring: "Đang bàn giao",
  completed: "Đã bàn giao",
  failed: "Bị từ chối",
}

const sampleLog: EventRecord[] = [
  { id: "1", projectId: "p", taskId: "t1", type: "run.started", payload: {}, createdAt: new Date(0) },
  { id: "2", projectId: "p", taskId: "t1", type: "run.completed", payload: {}, createdAt: new Date(0) },
]

describe("ActivityTabs", () => {
  it("renders Hoạt động heading with 3 tabs and keeps Nhật ký collapsed by default", () => {
    const html = renderToString(
      <ActivityTabs
        edges={{
          "implementation->verification": "completed",
          "verification->security": "failed",
        }}
        nodes={{}}
        log={sampleLog}
        stageLabel={(s) => s}
        edgeLabels={edgeLabels}
        emptyLogLabel="Không có sự kiện"
      />
    )

    expect(html).toContain("Hoạt động")
    expect(html).toContain("Handoff (2)")
    expect(html).toContain("Dòng thời gian")
    expect(html).toContain("Nhật ký (2)")
    expect(html).toContain('data-testid="activity-panel-handoff"')
    expect(html).not.toContain('data-testid="activity-panel-log"')
    expect(html).not.toContain("#1 run.started")

    // Rejected handoff appears first and in red
    const failedIdx = html.indexOf('data-testid="handoff-edge-verification-&gt;security"')
    const okIdx = html.indexOf('data-testid="handoff-edge-implementation-&gt;verification"')
    expect(failedIdx).toBeGreaterThan(-1)
    expect(okIdx).toBeGreaterThan(-1)
    expect(failedIdx).toBeLessThan(okIdx)
    expect(html).toContain("bg-red-50/70")
  })

  it("renders relative times with full ISO time in title attribute on timeline tab", () => {
    const now = Date.parse("2026-11-29T10:03:00Z")
    const html = renderToString(
      <ActivityTabs
        edges={{}}
        nodes={{
          implementation: { status: "completed", startedAt: "2026-11-29T10:00:00Z" },
        }}
        log={[]}
        stageLabel={(s) => s}
        edgeLabels={edgeLabels}
        emptyLogLabel="Không có sự kiện"
        defaultTab="timeline"
        now={now}
      />
    )

    expect(html).toContain('data-testid="activity-panel-timeline"')
    expect(html).toContain("3 phút trước")
    expect(html).toContain('title="2026-11-29T10:00:00Z"')
  })

  it("renders event log lines when Nhật ký tab is active", () => {
    const html = renderToString(
      <ActivityTabs
        edges={{}}
        nodes={{}}
        log={sampleLog}
        stageLabel={(s) => s}
        edgeLabels={edgeLabels}
        emptyLogLabel="Không có sự kiện"
        defaultTab="log"
      />
    )

    expect(html).toContain('data-testid="activity-panel-log"')
    expect(html).toContain("#1 run.started")
    expect(html).toContain("#2 run.completed")
  })

  it("formats relative times across seconds, minutes, hours, and days", () => {
    const now = Date.parse("2026-11-29T12:00:00Z")
    expect(formatRelativeTimeVi("2026-11-29T11:59:55Z", now)).toBe("vừa xong")
    expect(formatRelativeTimeVi("2026-11-29T11:59:30Z", now)).toBe("30 giây trước")
    expect(formatRelativeTimeVi("2026-11-29T11:57:00Z", now)).toBe("3 phút trước")
    expect(formatRelativeTimeVi("2026-11-29T10:00:00Z", now)).toBe("2 giờ trước")
    expect(formatRelativeTimeVi("2026-11-27T12:00:00Z", now)).toBe("2 ngày trước")
  })

  it("shows empty context prompt when hasContext is false", () => {
    const html = renderToString(
      <ActivityTabs
        edges={{}}
        nodes={{}}
        log={[]}
        stageLabel={(s) => s}
        edgeLabels={edgeLabels}
        emptyLogLabel="Không có sự kiện"
        hasContext={false}
      />
    )

    expect(html).toContain('data-testid="activity-empty-context"')
    expect(html).toContain("Chọn một plan hoặc task để xem hoạt động")
    expect(html).not.toContain("Chưa có bàn giao nào")
  })

  it("renders with English dictionary labels without Vietnamese diacritics", () => {
    const now = Date.parse("2026-11-29T10:03:00Z")
    const enMission = dictionaries.en.aiOffice.mission
    const html = renderToString(
      <ActivityTabs
        edges={{}}
        nodes={{ implementation: { status: "completed", startedAt: "2026-11-29T10:00:00Z" } }}
        log={sampleLog}
        stageLabel={(s) => enMission.stages[s as keyof typeof enMission.stages] ?? s}
        edgeLabels={enMission.edge}
        emptyLogLabel={enMission.empty}
        labels={enMission.activity}
        defaultTab="timeline"
        now={now}
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("Activity")
    expect(html).toContain("Timeline")
    expect(html).toContain("Log (2)")
    expect(html).toContain("3m ago")
    expect(html).not.toMatch(/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/)
  })

  it("renders with Vietnamese dictionary labels without English defaults", () => {
    const now = Date.parse("2026-11-29T10:03:00Z")
    const viMission = dictionaries.vi.aiOffice.mission
    const html = renderToString(
      <ActivityTabs
        edges={{}}
        nodes={{ implementation: { status: "completed", startedAt: "2026-11-29T10:00:00Z" } }}
        log={sampleLog}
        stageLabel={(s) => viMission.stages[s as keyof typeof viMission.stages] ?? s}
        edgeLabels={viMission.edge}
        emptyLogLabel={viMission.empty}
        labels={viMission.activity}
        defaultTab="timeline"
        now={now}
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("Hoạt động")
    expect(html).toContain("Dòng thời gian")
    expect(html).toContain("Nhật ký (2)")
    expect(html).toContain("3 phút trước")
    for (const forbidden of [
      "Stage details",
      "Run history",
      "Totals",
      "Needs you",
      "Failed",
      "Work &amp; Tasks",
      "Timeline",
      "Activity",
    ]) {
      expect(html).not.toContain(forbidden)
    }
  })
})
