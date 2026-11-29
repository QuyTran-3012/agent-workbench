import { describe, expect, it } from "vitest"

import {
  buildFlowLayout,
  DEFAULT_PLANNING_STAGES,
  FLOW_VERTICAL_BREAKPOINT,
  LANE_GAP,
  MAX_PER_ROW,
  NODE_HEIGHT,
  resolveFlowLayoutMode,
  ROW_GAP,
  VERTICAL_LANE_GAP,
  VERTICAL_NODE_HEIGHT,
  VERTICAL_ROW_GAP,
  type FlowLayoutLabels,
} from "./flow-layout"

const labels: FlowLayoutLabels = {
  stages: {
    requirements: "Requirements",
    architecture: "Architecture",
    planning: "Planning",
    "ui-design": "UI Design",
    "design-validation": "Design Validation",
    implementation: "Implementation",
    verification: "Verification",
    security: "Security",
    git: "Git",
    "final-review": "Final Review",
    "browser-qa": "Browser QA",
    push: "Push",
    deployment: "Deployment",
  },
  status: {
    idle: "Chờ",
    running: "Đang chạy",
    completed: "Hoàn tất",
    failed: "Lỗi",
    blocked: "Cần bạn",
  },
  lanes: {
    planning: "Planning",
    execution: "Execution",
    browserQa: "Browser QA",
    release: "Release",
  },
}

describe("flow-layout", () => {
  describe("resolveFlowLayoutMode", () => {
    it("returns vertical 1-column layout when container width is below 720px", () => {
      expect(FLOW_VERTICAL_BREAKPOINT).toBe(720)
      expect(resolveFlowLayoutMode(420)).toEqual({ orientation: "vertical", maxPerRow: 1 })
      expect(resolveFlowLayoutMode(430)).toEqual({ orientation: "vertical", maxPerRow: 1 })
      expect(resolveFlowLayoutMode(719)).toEqual({ orientation: "vertical", maxPerRow: 1 })
    })

    it("returns horizontal layout when container width is at least 720px or unspecified", () => {
      expect(resolveFlowLayoutMode(undefined)).toEqual({
        orientation: "horizontal",
        maxPerRow: MAX_PER_ROW,
      })
      expect(resolveFlowLayoutMode(null)).toEqual({
        orientation: "horizontal",
        maxPerRow: MAX_PER_ROW,
      })
      expect(resolveFlowLayoutMode(720)).toEqual({ orientation: "horizontal", maxPerRow: 3 })
      expect(resolveFlowLayoutMode(836)).toEqual({ orientation: "horizontal", maxPerRow: 4 })
      expect(resolveFlowLayoutMode(1000)).toEqual({
        orientation: "horizontal",
        maxPerRow: MAX_PER_ROW,
      })
      expect(resolveFlowLayoutMode(1200)).toEqual({
        orientation: "horizontal",
        maxPerRow: MAX_PER_ROW,
      })
    })
  })

  describe("buildFlowLayout orientation", () => {
    const executionStages = ["implementation", "verification", "security", "git", "final-review"]

    it("stacks all lanes vertically in one column with downward edges for narrow containers (< 720px)", () => {
      const layout = buildFlowLayout({
        lanes: { execution: executionStages },
        nodes: {},
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
        contextKind: "task",
        containerWidth: 430,
      })

      expect(layout.orientation).toBe("vertical")
      expect(layout.maxPerRow).toBe(1)

      const orderedStages = [...executionStages, "browser-qa", "push", "deployment"]
      const stageNodes = orderedStages.map((id) => layout.flowNodes.find((n) => n.id === id)!)

      const expectedX = stageNodes[0].position.x
      for (let i = 0; i < stageNodes.length; i++) {
        expect(stageNodes[i].position.x).toBe(expectedX)
        if (i > 0) {
          expect(stageNodes[i].position.y).toBeGreaterThanOrEqual(
            stageNodes[i - 1].position.y + VERTICAL_ROW_GAP
          )
        }
      }

      // Vertical mode uses tighter node gaps (~40px above VERTICAL_NODE_HEIGHT) and lane gaps (~56px)
      expect(VERTICAL_ROW_GAP - VERTICAL_NODE_HEIGHT).toBe(40)
      expect(VERTICAL_LANE_GAP).toBe(56)
      const implNode = layout.flowNodes.find((n) => n.id === "implementation")!
      const verifNode = layout.flowNodes.find((n) => n.id === "verification")!
      expect(verifNode.position.y - implNode.position.y).toBe(VERTICAL_ROW_GAP)

      const reviewNode = layout.flowNodes.find((n) => n.id === "final-review")!
      const browserQaTitle = layout.flowNodes.find((n) => n.id === "lane-title-browser-qa")!
      const browserQaNode = layout.flowNodes.find((n) => n.id === "browser-qa")!
      expect(browserQaNode.position.y - reviewNode.position.y).toBe(
        VERTICAL_NODE_HEIGHT + VERTICAL_LANE_GAP
      )
      expect(browserQaTitle.position.y - reviewNode.position.y).toBe(
        VERTICAL_NODE_HEIGHT + VERTICAL_LANE_GAP - 30
      )

      // Lane labels remain present above their first node
      for (const laneId of ["execution", "browser-qa", "release"]) {
        const titleNode = layout.flowNodes.find((n) => n.id === `lane-title-${laneId}`)!
        expect(titleNode).toBeDefined()
        expect(titleNode.position.x).toBe(expectedX)
      }
      expect(browserQaTitle.position.y).toBeLessThan(browserQaNode.position.y)

      // All edges connect downward
      expect(layout.flowEdges.length).toBe(orderedStages.length - 1)
      for (const edge of layout.flowEdges) {
        expect(edge.sourceHandle).toBe("bottom")
        expect(edge.targetHandle).toBe("top")
      }

      // Canvas grows vertically so all nodes fit without clipping
      const lastNode = stageNodes[stageNodes.length - 1]
      expect(layout.canvasHeight).toBeGreaterThanOrEqual(lastNode.position.y + NODE_HEIGHT + 40)
    })

    it("keeps horizontal layout when container width is wide (>= 1000px)", () => {
      const layout = buildFlowLayout({
        lanes: { execution: executionStages },
        nodes: {},
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
        contextKind: "task",
        containerWidth: 1120,
      })

      expect(layout.orientation).toBe("horizontal")
      expect(layout.maxPerRow).toBe(5)

      const execNodes = executionStages.map((id) => layout.flowNodes.find((n) => n.id === id)!)
      const rowY = execNodes[0].position.y
      for (let i = 0; i < execNodes.length; i++) {
        expect(execNodes[i].position.y).toBe(rowY)
        if (i > 0) {
          expect(execNodes[i].position.x).toBeGreaterThan(execNodes[i - 1].position.x)
        }
      }

      const intraExecEdges = layout.flowEdges.slice(0, 4)
      for (const edge of intraExecEdges) {
        expect(edge.sourceHandle).toBe("right")
        expect(edge.targetHandle).toBe("left")
      }
    })

    it("wraps horizontal rows at 4 nodes for mid-wide containers (720px..999px) so nodes are not clipped", () => {
      const layout = buildFlowLayout({
        lanes: { execution: executionStages },
        nodes: {},
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
        contextKind: "task",
        containerWidth: 836,
      })

      expect(layout.orientation).toBe("horizontal")
      expect(layout.maxPerRow).toBe(4)

      const gitNode = layout.flowNodes.find((n) => n.id === "git")!
      const reviewNode = layout.flowNodes.find((n) => n.id === "final-review")!
      expect(reviewNode.position.y).toBe(gitNode.position.y + ROW_GAP)

      const wrapEdge = layout.flowEdges.find((e) => e.id === "git->final-review")!
      expect(wrapEdge.sourceHandle).toBe("bottom")
      expect(wrapEdge.targetHandle).toBe("top")
    })

    it("supports showBrowserQa: false directly in buildFlowLayout for horizontal and vertical layouts", () => {
      const horiz = buildFlowLayout({
        lanes: { execution: ["implementation", "verification", "security", "final-review", "git"] },
        nodes: {},
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
        contextKind: "task",
        containerWidth: 1120,
        showBrowserQa: false,
      })

      expect(horiz.flowNodes.some((n) => n.id === "browser-qa")).toBe(false)
      expect(horiz.flowNodes.some((n) => n.id === "lane-title-browser-qa")).toBe(false)
      expect(horiz.flowEdges.some((e) => e.id === "git->push")).toBe(true)
      const horizGit = horiz.flowNodes.find((n) => n.id === "git")!
      const horizPush = horiz.flowNodes.find((n) => n.id === "push")!
      expect(horizPush.position.y - horizGit.position.y).toBe(NODE_HEIGHT + LANE_GAP)
      expect(horiz.canvasHeight).toBe(460)

      const vert = buildFlowLayout({
        lanes: { execution: ["implementation", "verification", "security", "final-review", "git"] },
        nodes: {},
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
        contextKind: "task",
        containerWidth: 430,
        showBrowserQa: false,
      })

      expect(vert.flowNodes.some((n) => n.id === "browser-qa")).toBe(false)
      expect(vert.flowEdges.some((e) => e.id === "git->push")).toBe(true)
      const vertGit = vert.flowNodes.find((n) => n.id === "git")!
      const vertReleaseTitle = vert.flowNodes.find((n) => n.id === "lane-title-release")!
      const vertPush = vert.flowNodes.find((n) => n.id === "push")!
      expect(vertPush.position.y - vertGit.position.y).toBe(
        VERTICAL_NODE_HEIGHT + VERTICAL_LANE_GAP
      )
      expect(vertReleaseTitle.position.y - vertGit.position.y).toBe(
        VERTICAL_NODE_HEIGHT + VERTICAL_LANE_GAP - 30
      )
    })
  })
})
