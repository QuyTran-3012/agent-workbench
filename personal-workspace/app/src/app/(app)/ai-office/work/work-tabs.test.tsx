import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { renderToString } from "react-dom/server"

const mockRefresh = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}))

import { WorkTabs, type WorkTaskItem } from "./work-tabs"
import type { PlanData } from "@/components/ai-office/plan-viewer"
import { dictionaries } from "@/lib/i18n"

function createMockDom(initialHref: string) {
  let currentHref = initialHref
  const replaceState = vi.fn((_data: unknown, _unused: string, url?: string | URL | null) => {
    if (url) {
      currentHref = new URL(String(url), currentHref).toString()
    }
  })
  const reload = vi.fn()

  class MockText {
    nodeType = 3
    nodeValue: string
    parentNode: MockElement | null = null
    ownerDocument: unknown
    constructor(text: string, ownerDocument: unknown) {
      this.nodeValue = text
      this.ownerDocument = ownerDocument
    }
  }

  class MockElement {
    nodeType = 1
    tagName: string
    style: Record<string, string> = {}
    attributes = new Map<string, string>()
    children: Array<MockElement | MockText> = []
    parentNode: MockElement | null = null
    ownerDocument: unknown
    listeners = new Map<string, Set<(ev: unknown) => void>>()
    value = ""
    checked = false
    disabled = false
    selected = false
    defaultSelected = false

    get options() {
      return this.children.filter(
        (c): c is MockElement => c instanceof MockElement && c.tagName === "OPTION"
      )
    }

    constructor(tag: string, ownerDoc: unknown) {
      this.tagName = tag ? tag.toUpperCase() : "DIV"
      this.ownerDocument = ownerDoc
    }
    get nodeName() {
      return this.tagName
    }
    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v))
    }
    getAttribute(k: string) {
      return this.attributes.get(k) ?? null
    }
    removeAttribute(k: string) {
      this.attributes.delete(k)
    }
    appendChild(c: MockElement | MockText) {
      c.parentNode = this
      this.children.push(c)
      return c
    }
    removeChild(c: MockElement | MockText) {
      c.parentNode = null
      this.children = this.children.filter((x) => x !== c)
      return c
    }
    insertBefore(newChild: MockElement | MockText, refNode: MockElement | MockText | null) {
      newChild.parentNode = this
      const idx = refNode ? this.children.indexOf(refNode) : -1
      if (idx !== -1) {
        this.children.splice(idx, 0, newChild)
      } else {
        this.children.push(newChild)
      }
      return newChild
    }
    replaceChild(newChild: MockElement | MockText, oldChild: MockElement | MockText) {
      newChild.parentNode = this
      oldChild.parentNode = null
      const idx = this.children.indexOf(oldChild)
      if (idx !== -1) this.children[idx] = newChild
      return oldChild
    }
    addEventListener(type: string, fn: (ev: unknown) => void) {
      let set = this.listeners.get(type)
      if (!set) {
        set = new Set()
        this.listeners.set(type, set)
      }
      set.add(fn)
    }
    removeEventListener(type: string, fn: (ev: unknown) => void) {
      this.listeners.get(type)?.delete(fn)
    }
    dispatchEvent(type: string, extra: Record<string, unknown> = {}) {
      let stopped = false
      const ev = {
        type,
        target: this,
        currentTarget: this as MockElement,
        bubbles: true,
        cancelable: true,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true
        },
        stopPropagation() {
          stopped = true
        },
        ...extra,
      }
      const emit = (node: MockElement | null) => {
        if (!node || stopped) return
        ev.currentTarget = node
        const fns = node.listeners.get(type)
        if (fns) {
          for (const fn of Array.from(fns)) {
            fn(ev)
          }
        }
        emit(node.parentNode)
      }
      emit(this)
    }
    get textContent(): string {
      return this.getText()
    }
    set textContent(value: string) {
      for (const c of this.children) {
        c.parentNode = null
      }
      this.children = value ? [new MockText(String(value), this.ownerDocument)] : []
      if (this.children[0]) {
        this.children[0].parentNode = this
      }
    }
    getText(): string {
      return this.children
        .map((c) => (c instanceof MockText ? c.nodeValue : c.getText()))
        .join("")
    }
    findAll(pred: (el: MockElement) => boolean): MockElement[] {
      const out: MockElement[] = []
      if (pred(this)) out.push(this)
      for (const c of this.children) {
        if (c instanceof MockElement) out.push(...c.findAll(pred))
      }
      return out
    }
  }

  class MockHTMLElement extends MockElement {}

  const mockDoc = {
    nodeType: 9,
    createElement: (tag: string) => new MockHTMLElement(tag, mockDoc),
    createElementNS: (_ns: string, tag: string) => new MockElement(tag, mockDoc),
    createTextNode: (text: string) => new MockText(text, mockDoc),
    addEventListener: () => {},
    removeEventListener: () => {},
    activeElement: null,
    defaultView: null as unknown,
  }

  const MockHTMLIFrameElement = class {}
  const mockWindow = {
    location: {
      get href() {
        return currentHref
      },
      reload,
    },
    history: {
      replaceState,
    },
    document: mockDoc,
    HTMLIFrameElement: MockHTMLIFrameElement,
    addEventListener: () => {},
    removeEventListener: () => {},
    confirm: () => true,
    alert: () => {},
  }
  mockDoc.defaultView = mockWindow

  ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  ;(globalThis as unknown as { Node: unknown }).Node = MockElement
  ;(globalThis as unknown as { Element: unknown }).Element = MockElement
  ;(globalThis as unknown as { HTMLElement: unknown }).HTMLElement = MockHTMLElement
  ;(globalThis as unknown as { HTMLIFrameElement: unknown }).HTMLIFrameElement = MockHTMLIFrameElement
  ;(globalThis as unknown as { SVGElement: unknown }).SVGElement = class extends MockElement {}
  ;(globalThis as unknown as { document: unknown }).document = mockDoc
  ;(globalThis as unknown as { window: unknown }).window = mockWindow

  return {
    container: mockDoc.createElement("div"),
    getHref: () => currentHref,
    replaceState,
    reload,
  }
}

const samplePlans: PlanData[] = [
  {
    id: "plan-1",
    requestId: "req-1",
    requestTitle: "Auth Feature",
    planVersion: 12,
    runCount: 4,
    digest: "d".repeat(64),
    status: "active",
    tasks: [
      {
        id: "task-1",
        key: "TASK-1",
        title: "Build Auth",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "WAITING_APPROVAL",
        version: 1,
      },
    ],
    artifacts: [],
  },
  {
    id: "plan-2",
    requestId: "req-2",
    requestTitle: "Billing Feature",
    planVersion: 5,
    runCount: 0,
    digest: "e".repeat(64),
    status: "active",
    tasks: [
      {
        id: "task-2",
        key: "TASK-2",
        title: "Build Billing",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "WAITING_APPROVAL",
        version: 1,
      },
    ],
    artifacts: [],
  },
]

const sampleTasks: WorkTaskItem[] = [
  {
    id: "task-1",
    key: "TASK-1",
    title: "Build Auth",
    phase: "implementation",
    assignedRole: "developer",
    priority: "high",
    state: "WAITING_APPROVAL",
    version: 1,
    planId: "plan-1",
  },
  {
    id: "task-2",
    key: "TASK-2",
    title: "Build Billing",
    phase: "implementation",
    assignedRole: "developer",
    priority: "high",
    state: "WAITING_APPROVAL",
    version: 1,
    planId: "plan-2",
  },
]

describe("WorkTabs", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test("renders runCount and lastFailedStage correctly in tasks tab", () => {
    const tasks: WorkTaskItem[] = [
      {
        id: "task-1",
        key: "TASK-001",
        title: "Build feature A",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "FAILED",
        version: 5,
        runCount: 3,
        lastFailedStage: "final-review",
      },
      {
        id: "task-2",
        key: "TASK-002",
        title: "Build feature B",
        phase: "implementation",
        assignedRole: "reviewer",
        priority: "medium",
        state: "PLANNED",
        version: 1,
        runCount: 0,
        lastFailedStage: null,
      },
    ]

    const html = renderToString(
      <WorkTabs
        projects={[{ id: "p1", key: "proj", name: "Project 1" }]}
        initialRequests={[]}
        initialPlans={[]}
        initialTasks={tasks}
        initialTab="tasks"
      />
    )

    // A task with runCount 3 and lastFailedStage "final-review" renders "Đã chạy 3 lần · lỗi ở final-review"
    expect(html).toContain("Đã chạy 3 lần · lỗi ở final-review")

    // runCount 0 renders "Chưa chạy"
    expect(html).toContain("Chưa chạy")

    // "Phiên bản" no longer appears
    expect(html).not.toContain("Phiên bản")
  })

  test("renders Vietnamese-only tab labels", () => {
    const html = renderToString(
      <WorkTabs
        projects={[]}
        initialRequests={[]}
        initialPlans={[]}
        initialTasks={[]}
        initialTab="requests"
      />
    )

    expect(html).toContain("Bản nháp chờ lập plan")
    expect(html).toContain("Kế hoạch")
    expect(html).toContain("Tác vụ")
    expect(html).not.toContain("Draft chờ lập plan")
    expect(html).not.toContain("Kế hoạch (Plans)")
    expect(html).not.toContain("Tác vụ (Tasks)")
  })

  test("highlights active tab chip from initialTab and shows run count on plans", () => {
    const html = renderToString(
      <WorkTabs
        projects={[]}
        initialRequests={[]}
        initialPlans={samplePlans}
        initialTasks={[]}
        initialTab="plans"
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain('aria-selected="true"')
    expect(html).toContain("Auth Feature · 4 lần chạy")
    expect(html).toContain("Billing Feature · 0 lần chạy")
    expect(html).toContain("v12")
    expect(html).not.toContain("Phiên bản")
  })

  test("takes initial plan from initialPlanId and falls back to first plan when unknown", () => {
    const htmlPlan2 = renderToString(
      <WorkTabs
        projects={[]}
        initialRequests={[]}
        initialPlans={samplePlans}
        initialTasks={sampleTasks}
        initialTab="plans"
        initialPlanId="plan-2"
      />
    ).replace(/<!-- -->/g, "")

    expect(htmlPlan2).toContain("Plan: Billing Feature")
    expect(htmlPlan2).toContain("v5")
    expect(htmlPlan2).toContain("TASK-2")

    const htmlFallback = renderToString(
      <WorkTabs
        projects={[]}
        initialRequests={[]}
        initialPlans={samplePlans}
        initialTasks={sampleTasks}
        initialTab="plans"
        initialPlanId="non-existent-plan"
      />
    ).replace(/<!-- -->/g, "")

    expect(htmlFallback).toContain("Plan: Auth Feature")
    expect(htmlFallback).toContain("v12")
  })

  test("takes initial task from initialTaskId when on tasks tab", () => {
    const html = renderToString(
      <WorkTabs
        projects={[]}
        initialRequests={[]}
        initialPlans={samplePlans}
        initialTasks={sampleTasks}
        initialTab="tasks"
        initialTaskId="task-2"
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("TASK-2")
    expect(html).toContain("Build Billing")
  })

  test("keeps selected plan after simulated approve (router.refresh called, no window.location.reload) and updates URL on plan/task selection", async () => {
    const dom = createMockDom("http://localhost:3000/ai-office/work?tab=plans")
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === "/api/ai-office/plans/plan-2/approve") {
        return {
          ok: true,
          json: async () => ({ ok: true, data: { approved: true } }),
        } as Response
      }
      return {
        ok: true,
        json: async () => ({ ok: true, data: [] }),
      } as Response
    })
    vi.stubGlobal("fetch", mockFetch)

    const root = createRoot(dom.container as unknown as HTMLElement)

    await act(async () => {
      root.render(
        <WorkTabs
          projects={[]}
          initialRequests={[]}
          initialPlans={samplePlans}
          initialTasks={sampleTasks}
          initialTab="plans"
        />
      )
    })

    // 1. Select plan-2 in Plans dropdown -> writes plan=plan-2 to URL
    const planSelect = dom.container.findAll(
      (el) => el.tagName === "SELECT" && el.getAttribute("aria-label") === "Chọn plan"
    )[0]
    expect(planSelect).toBeDefined()

    await act(async () => {
      planSelect.value = "plan-2"
      planSelect.dispatchEvent("change")
    })

    expect(dom.getHref()).toContain("tab=plans")
    expect(dom.getHref()).toContain("plan=plan-2")
    expect(dom.container.getText()).toContain("Plan: Billing Feature")

    // 2. Open ApprovalDialog and click approve button -> calls router.refresh(), NOT window.location.reload(), and keeps plan-2
    const openApproveBtn = dom.container.findAll(
      (el) => el.tagName === "BUTTON" && el.getText().includes("Phê duyệt kế hoạch")
    )[0]
    expect(openApproveBtn).toBeDefined()

    await act(async () => {
      openApproveBtn.dispatchEvent("click")
    })

    const confirmApproveBtn = dom.container.findAll(
      (el) => el.tagName === "BUTTON" && el.getText().includes("Xác nhận duyệt")
    )[0]
    expect(confirmApproveBtn).toBeDefined()

    await act(async () => {
      confirmApproveBtn.dispatchEvent("click")
    })

    expect(dom.reload).not.toHaveBeenCalled()
    expect(mockRefresh).toHaveBeenCalledTimes(1)
    expect(dom.getHref()).toContain("plan=plan-2")
    expect(dom.container.getText()).toContain("Plan: Billing Feature")

    // Simulate server returning refreshed plans with plan-2 APPROVED
    const refreshedPlans: PlanData[] = samplePlans.map((p) =>
      p.id === "plan-2"
        ? { ...p, tasks: p.tasks?.map((t) => ({ ...t, state: "APPROVED" })) }
        : p
    )
    await act(async () => {
      root.render(
        <WorkTabs
          projects={[]}
          initialRequests={[]}
          initialPlans={refreshedPlans}
          initialTasks={sampleTasks}
          initialTab="plans"
        />
      )
    })

    expect(dom.container.getText()).toContain("Plan: Billing Feature")
    expect(dom.container.getText()).toContain("APPROVED")

    // 3. Selecting a task from Plans tab writes task=<id> and tab=tasks to URL
    const taskRow = dom.container.findAll(
      (el) => el.tagName === "DIV" && el.getText().includes("TASK-2") && el.getText().includes("Build Billing")
    ).pop()
    expect(taskRow).toBeDefined()

    await act(async () => {
      taskRow!.dispatchEvent("click")
    })

    expect(dom.getHref()).toContain("tab=tasks")
    expect(dom.getHref()).toContain("task=task-2")

    await act(async () => {
      root.unmount()
    })
  })

  test("groups tasks by plan, sorts keys naturally, shows Vietnamese states and blockedBy", () => {
    const groupedPlans: PlanData[] = [
      {
        id: "plan-active",
        requestId: "req-a",
        requestTitle: "P04 · Work Tab",
        planVersion: 1,
        digest: "a".repeat(64),
        status: "active",
        tasks: [],
      },
      {
        id: "plan-done",
        requestId: "req-b",
        requestTitle: "P03 · Trang chủ",
        planVersion: 1,
        digest: "b".repeat(64),
        status: "active",
        tasks: [],
      },
    ]

    const groupedTasks: WorkTaskItem[] = [
      {
        id: "t-1001",
        key: "TASK-1001",
        title: "Late task",
        phase: "implementation",
        assignedRole: "developer",
        priority: "medium",
        state: "WAITING_APPROVAL",
        version: 1,
        planId: "plan-active",
        dependencies: [
          {
            dependsOnTaskId: "t-301",
            dependsOnTask: { id: "t-301", key: "TASK-301", title: "Dep", state: "RUNNING" },
          },
        ],
      },
      {
        id: "t-101",
        key: "TASK-101",
        title: "Early task",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "APPROVED",
        version: 1,
        planId: "plan-active",
      },
      {
        id: "t-done-1",
        key: "TASK-201",
        title: "Finished task",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "COMPLETED",
        version: 1,
        planId: "plan-done",
      },
    ]

    const html = renderToString(
      <WorkTabs
        projects={[]}
        initialRequests={[]}
        initialPlans={groupedPlans}
        initialTasks={groupedTasks}
        initialTab="tasks"
      />
    ).replace(/<!-- -->/g, "")

    // Group headers with n/N xong
    expect(html).toContain("P04 · Work Tab")
    expect(html).toContain("0/2 xong")
    expect(html).toContain("P03 · Trang chủ")
    expect(html).toContain("1/1 xong")

    // Natural sort: TASK-101 appears before TASK-1001
    expect(html.indexOf("TASK-101")).toBeLessThan(html.indexOf("TASK-1001"))

    // Vietnamese state labels
    expect(html).toContain("Sẵn sàng")
    expect(html).toContain("Chờ duyệt")
    expect(html).not.toContain(">WAITING_APPROVAL<")

    // Blocked indicator
    expect(html).toContain("Chờ TASK-301")

    // Completed plan starts collapsed so its task is not rendered initially
    expect(html).not.toContain("Finished task")
  })

  test("toggles collapsed plan group on click", async () => {
    const dom = createMockDom("http://localhost:3000/ai-office/work?tab=tasks")
    const donePlan: PlanData[] = [
      {
        id: "plan-done",
        requestId: "req-done",
        requestTitle: "Done Plan",
        planVersion: 1,
        digest: "c".repeat(64),
        status: "active",
      },
    ]
    const doneTasks: WorkTaskItem[] = [
      {
        id: "t-done",
        key: "TASK-1",
        title: "Completed Work",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "COMPLETED",
        version: 1,
        planId: "plan-done",
      },
    ]

    const root = createRoot(dom.container as unknown as HTMLElement)
    await act(async () => {
      root.render(
        <WorkTabs
          projects={[]}
          initialRequests={[]}
          initialPlans={donePlan}
          initialTasks={doneTasks}
          initialTab="tasks"
        />
      )
    })

    expect(dom.container.getText()).not.toContain("Completed Work")

    const headerBtn = dom.container.findAll(
      (el) => el.tagName === "BUTTON" && el.getText().includes("Done Plan")
    )[0]
    expect(headerBtn).toBeDefined()

    await act(async () => {
      headerBtn.dispatchEvent("click")
    })

    expect(dom.container.getText()).toContain("Completed Work")
    expect(dom.container.getText()).toContain("Xong")

    await act(async () => {
      root.unmount()
    })
  })

  test("renders tasks tab with English dictionary labels without Vietnamese diacritics", () => {
    const enTasks: WorkTaskItem[] = [
      {
        id: "t-1",
        key: "TASK-101",
        title: "Build auth",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "APPROVED",
        version: 1,
        planId: "plan-1",
        runCount: 0,
      },
      {
        id: "t-2",
        key: "TASK-102",
        title: "Write tests",
        phase: "verification",
        assignedRole: "qa",
        priority: "medium",
        state: "WAITING_APPROVAL",
        version: 1,
        planId: "plan-1",
        runCount: 2,
        lastFailedStage: "verification",
        dependencies: [
          {
            dependsOnTaskId: "t-1",
            dependsOnTask: { id: "t-1", key: "TASK-101", title: "Build auth", state: "APPROVED" },
          },
        ],
      },
    ]

    const html = renderToString(
      <WorkTabs
        projects={[]}
        initialRequests={[]}
        initialPlans={samplePlans}
        initialTasks={enTasks}
        initialTab="tasks"
        labels={dictionaries.en.aiOffice.work}
        locale="en"
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("Tasks (2)")
    expect(html).toContain("Ready")
    expect(html).toContain("Waiting approval")
    expect(html).toContain("Waiting for TASK-101")
    expect(html).toContain("Not run yet")
    expect(html).toContain("Ran 2 times · failed at verification")
    expect(html).not.toMatch(/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/)
  })

  test("renders tasks tab with Vietnamese dictionary labels without English defaults", () => {
    const viTasks: WorkTaskItem[] = [
      {
        id: "t-1",
        key: "TASK-101",
        title: "Xây dựng xác thực",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "FAILED",
        version: 1,
        planId: "plan-1",
        runCount: 1,
        lastFailedStage: "verification",
      },
      {
        id: "t-2",
        key: "TASK-102",
        title: "Kiểm thử",
        phase: "verification",
        assignedRole: "qa",
        priority: "medium",
        state: "WAITING_APPROVAL",
        version: 1,
        planId: "plan-1",
        runCount: 0,
      },
    ]

    const html = renderToString(
      <WorkTabs
        projects={[]}
        initialRequests={[]}
        initialPlans={samplePlans}
        initialTasks={viTasks}
        initialTab="tasks"
        labels={dictionaries.vi.aiOffice.work}
        locale="vi"
      />
    ).replace(/<!-- -->/g, "")

    expect(html).toContain("Tác vụ (2)")
    expect(html).toContain("Lỗi")
    expect(html).toContain("Chờ duyệt")
    expect(html).toContain("Chưa chạy")
    for (const forbidden of [
      "Stage details",
      "Run history",
      "Totals",
      "Needs you",
      "Failed",
      "Work &amp; Tasks",
      "Waiting approval",
      "Not run yet",
    ]) {
      expect(html).not.toContain(forbidden)
    }
  })

  test("formats cross-plan blockers as 'Chờ P02 · TASK-202' while keeping own-plan blockers as 'Chờ TASK-101' in vi and en", () => {
    const crossPlans: PlanData[] = [
      {
        id: "plan-2",
        requestId: "req-2",
        requestTitle: "P02 · Backend API",
        planVersion: 1,
        digest: "a".repeat(64),
        status: "active",
      },
      {
        id: "plan-3",
        requestId: "req-3",
        requestTitle: "P03 · Frontend UI",
        planVersion: 1,
        digest: "b".repeat(64),
        status: "active",
      },
    ]

    const crossTasks: WorkTaskItem[] = [
      {
        id: "t-202",
        key: "TASK-202",
        title: "API endpoint",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "RUNNING",
        version: 1,
        planId: "plan-2",
      },
      {
        id: "t-301",
        key: "TASK-301",
        title: "Local prep",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "APPROVED",
        version: 1,
        planId: "plan-3",
      },
      {
        id: "t-302",
        key: "TASK-302",
        title: "Cross-plan UI",
        phase: "implementation",
        assignedRole: "developer",
        priority: "high",
        state: "APPROVED",
        version: 1,
        planId: "plan-3",
        dependencies: [
          {
            dependsOnTaskId: "t-202",
            dependsOnTask: { id: "t-202", key: "TASK-202", title: "API endpoint", state: "RUNNING" },
          },
          {
            dependsOnTaskId: "t-301",
            dependsOnTask: { id: "t-301", key: "TASK-301", title: "Local prep", state: "APPROVED" },
          },
        ],
      },
    ]

    const htmlVi = renderToString(
      <WorkTabs
        projects={[]}
        initialRequests={[]}
        initialPlans={crossPlans}
        initialTasks={crossTasks}
        initialTab="tasks"
        labels={dictionaries.vi.aiOffice.work}
        locale="vi"
      />
    ).replace(/<!-- -->/g, "")

    expect(htmlVi).toContain("Chờ P02 · TASK-202, TASK-301")

    const htmlEn = renderToString(
      <WorkTabs
        projects={[]}
        initialRequests={[]}
        initialPlans={crossPlans}
        initialTasks={crossTasks}
        initialTab="tasks"
        labels={dictionaries.en.aiOffice.work}
        locale="en"
      />
    ).replace(/<!-- -->/g, "")

    expect(htmlEn).toContain("Waiting for P02 · TASK-202, TASK-301")
    expect(htmlEn).not.toMatch(/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ]/)
  })
})
