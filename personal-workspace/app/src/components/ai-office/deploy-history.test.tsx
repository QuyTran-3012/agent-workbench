import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import { dictionaries } from "@/lib/i18n"
import type { DeployHistoryRow } from "@/modules/ai-office/deploy-history"
import { DeployHistory } from "./deploy-history"

const projects = [
  { id: "p1", key: "mekong", name: "Mekong Contractors" },
  { id: "p2", key: "pw", name: "Personal Workspace" },
]

const sampleRows: DeployHistoryRow[] = [
  {
    id: "101",
    at: "2026-11-29T10:00:00.000Z",
    projectKey: "mekong",
    taskKey: "TASK-302",
    taskTitle: "Add deploy history",
    branch: "mekong-contractors",
    sha: "abcdef1234567890abcdef1234567890abcdef12",
    shortSha: "abcdef1",
    push: "pushed",
    deploy: "deployed",
    port: 3020,
    projectName: "mekong-contractors-app",
    durationMs: 25_000,
  },
  {
    id: "102",
    at: "2026-11-29T09:50:00.000Z",
    projectKey: "mekong",
    taskKey: "TASK-301",
    taskTitle: "Broken compose config",
    branch: "mekong-contractors",
    sha: "1111222233334444",
    shortSha: "1111222",
    push: "pushed",
    deploy: "failed",
    reason: "docker compose up exited 1: port 3020 already allocated",
    durationMs: 14_000,
  },
  {
    id: "103",
    at: "2026-11-29T09:40:00.000Z",
    projectKey: "pw",
    taskKey: "TASK-300",
    taskTitle: "Docs update only",
    branch: "main",
    sha: "9988776655",
    shortSha: "9988776",
    push: "merged_only",
    deploy: "skipped",
    reason: "No deployable changes",
  },
]

const fixedNow = Date.parse("2026-11-29T10:05:00.000Z")

describe("DeployHistory component", () => {
  it("renders status chips, task title, sha copy button, port, duration, and summary in Vietnamese", () => {
    const html = renderToString(
      <DeployHistory
        rows={sampleRows}
        projects={projects}
        labels={dictionaries.vi.aiOffice.releases}
        locale="vi"
        now={fixedNow}
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("TASK-302 · Add deploy history")
    expect(html).toContain("abcdef1")
    expect(html).toContain("Sao chép SHA đầy đủ")
    expect(html).toContain(":3020")
    expect(html).toContain("25s")
    expect(html).toContain("Đã push")
    expect(html).toContain("Đã deploy")
    expect(html).toContain("Chỉ gộp")
    expect(html).toContain("Bỏ qua")
    expect(html).toContain('title="No deployable changes"')
    expect(html).toContain("Lần deploy gần nhất:")
    expect(html).toContain("5 phút trước")
    // Collapsed by default: failed reason is not expanded below the row yet
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('data-testid="deploy-reason-row-102"')
    expect(html).not.toContain("docker compose up exited 1: port 3020 already allocated")
  })

  it("expands failure reason below the row when expanded", () => {
    const html = renderToString(
      <DeployHistory
        rows={sampleRows}
        projects={projects}
        labels={dictionaries.vi.aiOffice.releases}
        locale="vi"
        now={fixedNow}
        defaultExpandedIds={["102"]}
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('data-testid="deploy-reason-row-102"')
    expect(html).toContain('data-testid="deploy-reason-card-102"')
    expect(html).toContain("docker compose up exited 1: port 3020 already allocated")
  })

  it("renders empty state with hint when there are no rows", () => {
    const html = renderToString(
      <DeployHistory
        rows={[]}
        projects={projects}
        labels={dictionaries.vi.aiOffice.releases}
        locale="vi"
        now={fixedNow}
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain('data-testid="deploy-history-empty"')
    expect(html).toContain("Chưa có lần deploy nào")
    expect(html).toContain("nhánh chung và cấu hình deploy")
  })

  it("renders English labels without Vietnamese diacritics", () => {
    const html = renderToString(
      <DeployHistory
        rows={sampleRows}
        projects={projects}
        labels={dictionaries.en.aiOffice.releases}
        locale="en"
        now={fixedNow}
        defaultExpandedIds={["102"]}
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("Latest deploy:")
    expect(html).toContain("5m ago")
    expect(html).toContain("Pushed")
    expect(html).toContain("Deployed")
    expect(html).toContain("Merged only")
    expect(html).toContain("Skipped")
    expect(html).toContain("Failed")
    expect(html).toContain("Copy full SHA")
    expect(html).not.toMatch(
      /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/
    )
  })

  it("renders Vietnamese labels without leaked English UI strings", () => {
    const html = renderToString(
      <DeployHistory
        rows={sampleRows}
        projects={projects}
        labels={dictionaries.vi.aiOffice.releases}
        locale="vi"
        now={fixedNow}
        defaultExpandedIds={["102"]}
      />
    ).replace(/<!-- -->/g, "")

    for (const forbidden of [
      "Latest deploy",
      "Deploy history",
      "All projects",
      "Copy full SHA",
      "Show failure details",
      "Merged only",
      "Skipped",
      "No deploys yet",
    ]) {
      expect(html).not.toContain(forbidden)
    }
  })
})
