import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { Position, ReactFlowProvider, type EdgeProps, type Node, type NodeProps } from "@xyflow/react"

import { AgentNode } from "./agent-node"
import { StatusIndicator } from "./status-indicator"

import {
  DEFAULT_EXECUTION_STAGES,
  DEFAULT_PLANNING_STAGES,
  FLOW_FIT_VIEW_OPTIONS,
  FLOW_MIN_ZOOM,
  FLOW_PANEL_SIDE_BREAKPOINT,
  FlowCanvas,
  FlowDetailsBar,
  FlowDetailsPanel,
  FlowStageNode,
  HandoffFlowEdge,
  NODE_HEIGHT,
  LANE_GAP,
  ROW_GAP,
  MAX_PER_ROW,
  buildFlowLayout,
  resolveEdgeStatus,
  resolveFlowPanelLayout,
  type FlowCanvasLabels,
  type FlowStageNodeData,
} from "./flow-canvas"
import type { StageNode } from "@/modules/ai-office/event-projection"

const labels: FlowCanvasLabels = {
  stages: {
    requirements: "Requirements",
    planning: "Planning",
    architecture: "Architecture",
    "ui-design": "UI Design",
    "ux-research": "UX Research",
    wireframe: "Wireframe",
    "design-system": "Design System",
    "design-validation": "Design Validation",
    implementation: "Implementation",
    verification: "Verification",
    security: "Security",
    git: "Git",
    "final-review": "Final Review",
    deployment: "Deployment",
    push: "Push",
    "browser-qa": "Browser QA",
  },
  status: {
    idle: "Idle",
    running: "Running",
    completed: "Completed",
    failed: "Failed",
    blocked: "Needs you",
  },
  edge: {
    idle: "Idle",
    transferring: "Transferring",
    completed: "Done",
    failed: "Rejected",
  },
  lanes: {
    planning: "Planning Lane",
    execution: "Execution Lane",
    browserQa: "Browser QA Lane",
    release: "Release Lane",
  },
  onDemandCaption: "Chạy khi bạn yêu cầu",
  panel: {
    title: "Stage details",
    handoffTitle: "Handoff summary",
    status: "Status",
    cli: "CLI",
    role: "Role",
    startedAt: "Started at",
    usage: "Usage",
    tokens: "Tokens",
    cost: "Cost",
    from: "From",
    to: "To",
    artifacts: "Artifacts",
    noArtifacts: "No artifacts",
    close: "Close",
  },
}

const viLabels: FlowCanvasLabels = {
  stages: {
    requirements: "Yêu cầu",
    architecture: "Kiến trúc",
  },
  status: {
    idle: "Chờ",
    running: "Đang chạy",
    completed: "Hoàn tất",
    failed: "Lỗi",
    blocked: "Cần bạn",
  },
  edge: {
    idle: "Chờ",
    transferring: "Đang bàn giao",
    completed: "Đã bàn giao",
    failed: "Bị từ chối",
  },
  panel: {
    title: "Chi tiết giai đoạn",
    handoffTitle: "Tóm tắt bàn giao",
    status: "Trạng thái",
    cli: "CLI",
    role: "Vai trò",
    startedAt: "Bắt đầu lúc",
    usage: "Mức sử dụng",
    tokens: "Token",
    cost: "Chi phí",
    from: "Từ",
    to: "Đến",
    artifacts: "Tài liệu bàn giao",
    noArtifacts: "Không có tài liệu",
    close: "Đóng",
  },
}

describe("FlowCanvas component", () => {
  it("renders all stage nodes of both lanes and lane titles", () => {
    const nodes: Record<string, StageNode> = {}
    const html = renderToString(
      <FlowCanvas nodes={nodes} labels={labels} />
    )

    // Verify all planning stages are rendered
    for (const stage of DEFAULT_PLANNING_STAGES) {
      expect(html).toContain(`data-testid="node-${stage}"`)
    }

    // Verify all execution stages are rendered
    for (const stage of DEFAULT_EXECUTION_STAGES) {
      expect(html).toContain(`data-testid="node-${stage}"`)
    }

    // Verify lane titles are rendered
    expect(html).toContain("Planning Lane")
    expect(html).toContain("Execution Lane")
  })

  it("renders ui-design for new runs and still renders old stage names when present in a run", () => {
    // 1. New run (default)
    const newNodes: Record<string, StageNode> = {}
    const htmlNew = renderToString(
      <FlowCanvas nodes={newNodes} labels={labels} />
    )
    expect(htmlNew).toContain('data-testid="node-ui-design"')
    expect(htmlNew).not.toContain('data-testid="node-ux-research"')

    // 2. Old run with old stage names present in nodes
    const oldNodes: Record<string, StageNode> = {
      "ux-research": { status: "completed" },
      wireframe: { status: "running" },
      "design-system": { status: "idle" },
    }
    const htmlOld = renderToString(
      <FlowCanvas nodes={oldNodes} labels={labels} />
    )
    expect(htmlOld).toContain('data-testid="node-ux-research"')
    expect(htmlOld).toContain('data-testid="node-wireframe"')
    expect(htmlOld).toContain('data-testid="node-design-system"')
  })

  it("marks running node with running status text, bouncing dots, progress bar, and elapsed timer", () => {
    const nodes: Record<string, StageNode> = {
      requirements: {
        status: "running",
        role: "Lead Spec",
        cli: "claude",
        startedAt: "2026-11-29T10:00:00.000Z",
      },
    }

    const html = renderToString(
      <FlowCanvas nodes={nodes} labels={labels} />
    )

    expect(html).toContain('data-testid="node-requirements"')
    expect(html).toContain('data-status="running"')
    expect(html).toContain("Running")
    expect(html).toContain('data-testid="running-dots"')
    expect(html).toContain('data-testid="progress-requirements"')
    expect(html).toContain('data-testid="elapsed-requirements"')
    expect(html).toContain("--:--")
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain("motion-reduce:animate-none")
    expect(html).toContain("border-primary")
  })

  it("marks failed node with destructive border and failed edge with red/failed status", () => {
    const nodes: Record<string, StageNode> = {
      git: {
        status: "failed",
      },
    }

    const edges = {
      "requirements->architecture": "failed" as const,
    }

    const html = renderToString(
      <FlowCanvas nodes={nodes} edges={edges} labels={labels} />
    )

    // Failed node marked
    expect(html).toContain('data-testid="node-git"')
    expect(html).toContain("Failed")
    expect(html).toContain("border-destructive")

    // Failed edge marked in canvas
    expect(html).toMatch(/data-testid="edge-requirements(?:->|-&gt;)architecture"/)
    expect(html).toContain('data-status="failed"')

    // Custom edge component test (renders SVG with red stroke)
    const edgeHtml = renderToString(
      <svg>
        <HandoffFlowEdge
          id="requirements->architecture"
          source="requirements"
          target="architecture"
          sourceX={0}
          sourceY={0}
          targetX={100}
          targetY={100}
          sourcePosition={Position.Right}
          targetPosition={Position.Left}
          data={{ status: "failed" }}
        />
      </svg>
    )
    expect(edgeHtml).toMatch(/data-testid="edge-requirements(?:->|-&gt;)architecture"/)
    expect(edgeHtml).toContain('data-status="failed"')
    expect(edgeHtml).toContain("#ef4444")
  })

  it("handles node click and keyboard selection to show stage details panel", () => {
    const onSelectSpy = vi.fn()
    const nodeData = {
      stage: "requirements",
      stageLabel: "Requirements",
      status: "running" as const,
      statusLabel: "Running",
      cli: "claude",
      role: "requirement-analyst",
      startedAt: "2026-11-20T10:00:00.000Z",
      usage: { inputTokens: 1200, outputTokens: 800, costUsd: 0.015 },
      isSelected: false,
      onSelect: onSelectSpy,
    }

    // 1. Unit test node component click and keyboard handling
    const nodeElement = FlowStageNode({
      id: "requirements",
      data: nodeData,
      type: "stageNode",
      selected: false,
      zIndex: 0,
      isConnectable: false,
      positionAbsoluteX: 0,
      positionAbsoluteY: 0,
      dragging: false,
    } as unknown as NodeProps<Node<FlowStageNodeData>>)

    expect(nodeElement.props["tabIndex"]).toBe(0)
    expect(nodeElement.props["role"]).toBe("button")

    // Click triggers selection
    nodeElement.props.onClick()
    expect(onSelectSpy).toHaveBeenCalledWith("requirements")

    // Enter / Space key triggers selection
    const preventDefault = vi.fn()
    nodeElement.props.onKeyDown({ key: "Enter", preventDefault })
    expect(preventDefault).toHaveBeenCalled()
    expect(onSelectSpy).toHaveBeenCalledTimes(2)

    // 2. Render FlowCanvas with node selected -> details panel shown with all fields
    const nodes: Record<string, StageNode> = {
      requirements: {
        status: "running",
        cli: "claude",
        role: "requirement-analyst",
        startedAt: "2026-11-20T10:00:00.000Z",
        usage: { inputTokens: 1200, outputTokens: 800, costUsd: 0.015 },
      },
    }

    const html = renderToString(
      <FlowCanvas
        nodes={nodes}
        labels={labels}
        initialSelected={{ type: "node", stage: "requirements" }}
      />
    )

    expect(html).toContain('data-testid="flow-frame"')
    expect(html).toContain('data-testid="flow-details-panel"')
    expect(html).toContain("Stage details")
    expect(html).toContain("Requirements")
    expect(html).toContain("Running")
    expect(html).toContain('data-testid="panel-node-cli"')
    expect(html).toContain("claude")
    expect(html).toContain('data-testid="panel-node-role"')
    expect(html).toContain("requirement-analyst")
    expect(html).toContain('data-testid="panel-node-started-at"')
    expect(html).toContain('title="2026-11-20T10:00:00.000Z"')
    expect(html).toContain('data-testid="panel-node-elapsed"')
    expect(html).toContain("--:--")
    expect(html).toContain('data-testid="panel-node-usage"')
    expect(html).toContain("1,200 in / 800 out")
    expect(html).toContain("$0.0150")
    expect(html.indexOf('data-testid="flow-details-panel"')).toBeGreaterThan(
      html.indexOf('data-testid="flow-frame"')
    )
    expect(html.indexOf('data-testid="flow-details-panel"')).toBeGreaterThan(
      html.indexOf('data-testid="flow-canvas-skeleton"')
    )
    expect(html.indexOf('data-testid="flow-details-panel"')).toBeLessThan(
      html.indexOf('data-testid="flow-edges-summary"')
    )
  })

  it("handles edge click to show handoff summary with status and artifacts list", () => {
    const onSelectSpy = vi.fn()

    // 1. Edge component click and keyboard handling
    const edgeElement = HandoffFlowEdge({
      id: "requirements->architecture",
      source: "requirements",
      target: "architecture",
      sourceX: 0,
      sourceY: 0,
      targetX: 100,
      targetY: 100,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      data: {
        status: "completed",
        from: "requirements",
        to: "architecture",
        isSelected: false,
        onSelect: onSelectSpy,
      },
    } as unknown as EdgeProps)

    expect(edgeElement.props["role"]).toBe("button")
    expect(edgeElement.props["tabIndex"]).toBe(0)

    // Click triggers edge selection
    edgeElement.props.onClick()
    expect(onSelectSpy).toHaveBeenCalledWith(
      "requirements->architecture",
      "requirements",
      "architecture"
    )

    // Keydown triggers edge selection
    const preventDefault = vi.fn()
    edgeElement.props.onKeyDown({ key: " ", preventDefault })
    expect(preventDefault).toHaveBeenCalled()
    expect(onSelectSpy).toHaveBeenCalledTimes(2)

    // 2. Render FlowCanvas with edge selected & artifacts present
    const edges = {
      "requirements->architecture": "completed" as const,
    }
    const edgeArtifacts = {
      "requirements->architecture": ["requirements.md", "acceptance.md"],
    }

    const html = renderToString(
      <FlowCanvas
        nodes={{}}
        edges={edges}
        edgeArtifacts={edgeArtifacts}
        labels={labels}
        initialSelected={{
          type: "edge",
          edgeId: "requirements->architecture",
          from: "requirements",
          to: "architecture",
        }}
      />
    )

    expect(html).toContain('data-testid="flow-details-panel"')
    expect(html).toContain("Handoff summary")
    expect(html).toContain('data-testid="panel-heading"')
    expect(html).toContain("Requirements → Architecture")
    expect(html).toContain('data-testid="panel-edge-status"')
    expect(html).toContain("Done")
    expect(html).toContain('data-testid="panel-edge-artifacts"')
    expect(html).toContain("requirements.md")
    expect(html).toContain("acceptance.md")
  })

  it("shows fallback text when edge has no artifacts", () => {
    const html = renderToString(
      <FlowCanvas
        nodes={{}}
        edges={{ "requirements->architecture": "transferring" }}
        edgeArtifacts={{}}
        labels={labels}
        initialSelected={{
          type: "edge",
          edgeId: "requirements->architecture",
          from: "requirements",
          to: "architecture",
        }}
      />
    )

    expect(html).toContain('data-testid="panel-edge-no-artifacts"')
    expect(html).toContain("No artifacts")
  })

  it("closes details panel when Escape key is pressed or close button is clicked", () => {
    const onCloseSpy = vi.fn()

    // 1. FlowDetailsPanel Escape key onKeyDown
    const panelEl = FlowDetailsPanel({
      selection: { type: "node", stage: "requirements" },
      nodes: { requirements: { status: "running" } },
      labels,
      onClose: onCloseSpy,
    })

    const stopPropagation = vi.fn()
    panelEl.props.onKeyDown({ key: "Escape", stopPropagation })
    expect(stopPropagation).toHaveBeenCalled()
    expect(onCloseSpy).toHaveBeenCalledTimes(1)

    // 2. FlowDetailsPanel close button click
    const headerEl = panelEl.props.children[0]
    const closeBtn = headerEl.props.children[1]
    expect(closeBtn.props["data-testid"]).toBe("panel-close-btn")
    closeBtn.props.onClick()
    expect(onCloseSpy).toHaveBeenCalledTimes(2)

    // 2b. FlowDetailsBar alias delegates to the same details panel
    expect(FlowDetailsBar).toBe(FlowDetailsPanel)

    // 3. FlowCanvas without selection renders no details panel and frame holds just the diagram
    const closedHtml = renderToString(
      <FlowCanvas nodes={{}} labels={labels} selected={null} />
    )
    expect(closedHtml).toContain('data-testid="flow-frame"')
    expect(closedHtml).not.toContain('data-testid="flow-details-panel"')
    expect(closedHtml).not.toContain("bg-muted/40 p-3")

    // 3b. FlowCanvas forwards latestAttempt into the details bar when selected
    const withLatestHtml = renderToString(
      <FlowCanvas
        nodes={{ requirements: { status: "completed", cli: "claude", role: "coder" } }}
        labels={labels}
        selected={{ type: "node", stage: "requirements" }}
        latestAttempt={{
          id: "run-3",
          attempt: 3,
          status: "succeeded",
          cli: "claude",
          role: "coder",
          startedAt: "2026-11-28T10:10:00.000Z",
          endedAt: "2026-11-28T10:10:54.000Z",
          durationMs: 54000,
          exitCode: 0,
          errorKind: null,
          reason: null,
          skills: [],
          inputTokens: 100,
          outputTokens: 50,
          cachedTokens: 0,
          costUsd: null,
          files: { prompt: true, outputs: [], stdout: true, stderr: false },
          events: [],
        }}
      />
    )
    expect(withLatestHtml).toContain('data-testid="panel-latest-attempt"')
    expect(withLatestHtml).toContain("Lần chạy #3 · Thành công · 54s")

    // 4. FlowCanvas with selection renders details panel
    const openHtml = renderToString(
      <FlowCanvas
        nodes={{ requirements: { status: "running" } }}
        labels={labels}
        selected={{ type: "node", stage: "requirements" }}
      />
    )
    expect(openHtml).toContain('data-testid="flow-details-panel"')

    // 5. FlowCanvas with node selection and contextId no longer embeds StageAttempts
    const attemptsHtml = renderToString(
      <FlowCanvas
        nodes={{ requirements: { status: "running" } }}
        labels={labels}
        selected={{ type: "node", stage: "requirements" }}
        contextId="task-100"
        contextKind="task"
      />
    )
    expect(attemptsHtml).not.toContain('data-testid="stage-attempts"')

    // 6. FlowDetailsPanel renders compact one-line summary of the latest attempt when provided
    const latestHtml = renderToString(
      <FlowDetailsPanel
        selection={{ type: "node", stage: "requirements" }}
        nodes={{ requirements: { status: "completed", cli: "claude", role: "coder" } }}
        labels={labels}
        latestAttempt={{
          id: "run-3",
          attempt: 3,
          status: "succeeded",
          cli: "claude",
          role: "coder",
          startedAt: "2026-11-28T10:10:00.000Z",
          endedAt: "2026-11-28T10:10:54.000Z",
          durationMs: 54000,
          exitCode: 0,
          errorKind: null,
          reason: null,
          skills: [],
          inputTokens: 100,
          outputTokens: 50,
          cachedTokens: 0,
          costUsd: null,
          files: { prompt: true, outputs: [], stdout: true, stderr: false },
          events: [],
        }}
        onClose={onCloseSpy}
      />
    )
    expect(latestHtml).toContain('data-testid="panel-latest-attempt"')
    expect(latestHtml).toContain("Lần chạy #3 · Thành công · 54s")
  })

  it("renders docked side panel inside the flow frame with vertical labelled rows when selected and no panel when unselected", () => {
    const emptyHtml = renderToString(
      <FlowCanvas
        nodes={{ requirements: { status: "running", cli: "claude", role: "analyst" } }}
        labels={labels}
      />
    )
    expect(emptyHtml).toContain('data-testid="flow-frame"')
    expect(emptyHtml).not.toContain('data-testid="flow-details-panel"')

    const html = renderToString(
      <FlowCanvas
        nodes={{
          requirements: {
            status: "running",
            cli: "claude",
            role: "requirement-analyst",
            startedAt: "2026-11-20T10:00:00.000Z",
            usage: { inputTokens: 1200, outputTokens: 800, costUsd: 0.015 },
          },
        }}
        labels={labels}
        selected={{ type: "node", stage: "requirements" }}
        latestAttempt={{
          id: "run-3",
          attempt: 3,
          status: "succeeded",
          cli: "claude",
          role: "requirement-analyst",
          startedAt: "2026-11-28T10:10:00.000Z",
          endedAt: "2026-11-28T10:10:54.000Z",
          durationMs: 54000,
          exitCode: 0,
          errorKind: null,
          reason: null,
          skills: [],
          inputTokens: 1200,
          outputTokens: 800,
          cachedTokens: 0,
          costUsd: 0.015,
          files: { prompt: true, outputs: [], stdout: true, stderr: false },
          events: [],
        }}
      />
    )
    const frameIdx = html.indexOf('data-testid="flow-frame"')
    const skeletonIdx = html.indexOf('data-testid="flow-canvas-skeleton"')
    const panelIdx = html.indexOf('data-testid="flow-details-panel"')
    const edgesSummaryIdx = html.indexOf('data-testid="flow-edges-summary"')
    expect(frameIdx).toBeGreaterThan(-1)
    expect(skeletonIdx).toBeGreaterThan(frameIdx)
    expect(panelIdx).toBeGreaterThan(skeletonIdx)
    expect(edgesSummaryIdx).toBeGreaterThan(panelIdx)
    expect(html).not.toContain("inset-y-3")
    expect(html).not.toContain("absolute right-3")

    const frameHtml = html.slice(frameIdx, edgesSummaryIdx)
    expect(frameHtml).toContain("@container/flow")
    expect(frameHtml).toContain("@min-[900px]/flow:flex-row")
    expect(frameHtml).toContain("@min-[900px]/flow:w-[300px]")
    expect(frameHtml).toContain("@min-[900px]/flow:border-l")
    expect(frameHtml).toContain("border-t")
    expect(frameHtml).toContain("overflow-y-auto")
    expect(frameHtml).toContain("<dt")
    expect(frameHtml).toContain(">Status</dt>")
    expect(frameHtml).toContain(">CLI</dt>")
    expect(frameHtml).toContain(">Role</dt>")
    expect(frameHtml).toContain(">Started at</dt>")
    expect(frameHtml).toContain(">Usage</dt>")
    expect(frameHtml).toContain("Lần chạy #3 · Thành công · 54s")
  })

  it("renders bilingual labels properly in Vietnamese", () => {
    const html = renderToString(
      <FlowCanvas
        nodes={{
          requirements: {
            status: "running",
            cli: "claude",
            role: "requirement-analyst",
          },
        }}
        labels={viLabels}
        initialSelected={{ type: "node", stage: "requirements" }}
      />
    )

    expect(html).toContain("Chi tiết giai đoạn")
    expect(html).toContain("Yêu cầu")
    expect(html).toContain("Đang chạy")
    expect(html).toContain("Trạng thái")
    expect(html).toContain("CLI")
    expect(html).toContain("Vai trò")
  })

  it("draws 4 lanes for a task context with frontend-feature workflow: no security node and no deployment-before-release oddities", () => {
    const lanes = {
      execution: ["implementation", "verification", "git", "final-review"],
    }
    const html = renderToString(
      <FlowCanvas lanes={lanes} nodes={{}} labels={labels} />
    )

    // No security node
    expect(html).not.toContain('data-testid="node-security"')

    // All execution stages from workflow are rendered
    expect(html).toContain('data-testid="node-implementation"')
    expect(html).toContain('data-testid="node-verification"')
    expect(html).toContain('data-testid="node-git"')
    expect(html).toContain('data-testid="node-final-review"')

    // Browser QA and Release lanes are added automatically for task context
    expect(html).toContain('data-testid="node-browser-qa"')
    expect(html).toContain('data-testid="node-push"')
    expect(html).toContain('data-testid="node-deployment"')

    // Lane titles for drawn lanes
    expect(html).toContain('data-testid="lane-title-execution"')
    expect(html).toContain('data-testid="lane-title-browser-qa"')
    expect(html).toContain('data-testid="lane-title-release"')
    // Empty planning lane is not drawn
    expect(html).not.toContain('data-testid="lane-title-planning"')

    // Deployment is in Release lane after push
    expect(html).toMatch(/data-testid="edge-push(?:->|-&gt;)deployment"/)
    expect(html).toMatch(/push.*→.*deployment/)
  })

  it("dims push and deployment in lane Release when idle with on-demand caption", () => {
    const lanes = {
      execution: ["implementation", "verification", "git", "final-review"],
    }
    const html = renderToString(
      <FlowCanvas lanes={lanes} nodes={{}} labels={labels} />
    )

    // Release nodes are dimmed when idle
    expect(html).toMatch(/data-testid="node-push"[^>]*data-dimmed="true"/)
    expect(html).toMatch(/data-testid="node-deployment"[^>]*data-dimmed="true"/)
    expect(html).toMatch(/data-testid="node-push"[^>]*opacity-50/)
    expect(html).toMatch(/data-testid="node-deployment"[^>]*opacity-50/)

    // Caption is displayed
    expect(html).toContain('data-testid="caption-push"')
    expect(html).toContain('data-testid="caption-deployment"')
    expect(html).toContain("Chạy khi bạn yêu cầu")
  })

  it("passing browser-qa in lanes.execution draws Browser QA lane undimmed once the node is running", () => {
    const lanes = {
      execution: ["implementation", "verification", "browser-qa", "git", "final-review"],
    }
    const nodes: Record<string, StageNode> = {
      "browser-qa": { status: "running" },
    }
    const html = renderToString(
      <FlowCanvas lanes={lanes} nodes={nodes} labels={labels} />
    )

    expect(html).toContain('data-testid="node-browser-qa"')
    expect(html).toMatch(/data-testid="node-browser-qa"[^>]*data-dimmed="false"/)
    expect(html).not.toMatch(/data-testid="node-browser-qa"[^>]*opacity-50/)
    expect(html).not.toContain('data-testid="caption-browser-qa"')
  })

  it("no lanes prop still draws the 6 default execution nodes and default planning nodes", () => {
    const html = renderToString(<FlowCanvas nodes={{}} labels={labels} />)

    expect(DEFAULT_EXECUTION_STAGES).toHaveLength(6)
    for (const stage of DEFAULT_EXECUTION_STAGES) {
      expect(html).toContain(`data-testid="node-${stage}"`)
    }
    for (const stage of DEFAULT_PLANNING_STAGES) {
      expect(html).toContain(`data-testid="node-${stage}"`)
    }
  })

  it("clicking a dimmed node still calls onSelect", () => {
    const onSelectSpy = vi.fn()
    const nodeEl = FlowStageNode({
      id: "browser-qa",
      data: {
        stage: "browser-qa",
        stageLabel: "Browser QA",
        status: "idle",
        statusLabel: "Idle",
        isDimmed: true,
        caption: "Chạy khi bạn yêu cầu",
        isSelected: false,
        onSelect: onSelectSpy,
      },
      type: "stageNode",
      selected: false,
      zIndex: 0,
      isConnectable: false,
      positionAbsoluteX: 0,
      positionAbsoluteY: 0,
      dragging: false,
    } as unknown as NodeProps<Node<FlowStageNodeData>>)

    nodeEl.props.onClick()
    expect(onSelectSpy).toHaveBeenCalledWith("browser-qa")
  })

  it("configures static canvas and shows skeleton until initialized", () => {
    const html = renderToString(<FlowCanvas nodes={{}} labels={labels} />)

    // Skeleton is rendered on SSR/initial render
    expect(html).toContain('data-testid="flow-canvas-skeleton"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain("animate-pulse")

    // Canvas container fills parent height with sensible minimum height and background
    expect(html).toContain('data-testid="flow-canvas"')
    expect(html).toContain("h-full")
    expect(html).toContain("min-h-[420px]")
    expect(html).not.toMatch(/style="height:\s*\d+px/)
    expect(html).toContain("bg-card/40")
  })

  describe("resolveEdgeStatus", () => {
    it("resolves (undefined, completed, completed) → completed", () => {
      expect(resolveEdgeStatus(undefined, "completed", "completed")).toBe("completed")
    })

    it("resolves (idle, completed, completed) → completed", () => {
      expect(resolveEdgeStatus("idle", "completed", "completed")).toBe("completed")
    })

    it("resolves (failed, completed, completed) → failed", () => {
      expect(resolveEdgeStatus("failed", "completed", "completed")).toBe("failed")
    })

    it("resolves (undefined, completed, running) → idle", () => {
      expect(resolveEdgeStatus(undefined, "completed", "running")).toBe("idle")
    })

    it("resolves (transferring, running, idle) → transferring", () => {
      expect(resolveEdgeStatus("transferring", "running", "idle")).toBe("transferring")
    })
  })

  describe("Layout positions and edge handles", () => {
    it("with an execution lane of 5 stages, all 5 stage nodes share the same position.y, and every intra-lane edge uses sourceHandle right / targetHandle left", () => {
      const stages5 = ["implementation", "verification", "security", "git", "final-review"]
      const layout = buildFlowLayout({
        lanes: {
          execution: stages5,
        },
        nodes: {},
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
      })

      const stageNodes = layout.flowNodes.filter((n) => stages5.includes(n.id))
      expect(stageNodes).toHaveLength(5)
      const expectedY = stageNodes[0].position.y
      for (const node of stageNodes) {
        expect(node.position.y).toBe(expectedY)
      }

      const intraLaneEdges = layout.flowEdges.filter((e) =>
        stages5.slice(0, 4).map((s, idx) => `${s}->${stages5[idx + 1]}`).includes(e.id)
      )
      expect(intraLaneEdges).toHaveLength(4)
      for (const edge of intraLaneEdges) {
        expect(edge.sourceHandle).toBe("right")
        expect(edge.targetHandle).toBe("left")
      }
    })

    it("places the first node of lane N+1 exactly NODE_HEIGHT + LANE_GAP below the last row of lane N", () => {
      // Single-row lane N
      const singleRowLayout = buildFlowLayout({
        lanes: {
          planning: ["requirements", "architecture"],
          execution: ["implementation", "verification"],
        },
        nodes: {},
        labels,
        defaultPlanningStages: ["requirements", "architecture"],
      })
      const singlePlanningLastRowY = singleRowLayout.flowNodes.find((n) => n.id === "architecture")!.position.y
      const singleExecFirstNodeY = singleRowLayout.flowNodes.find((n) => n.id === "implementation")!.position.y
      expect(singleExecFirstNodeY - singlePlanningLastRowY).toBe(NODE_HEIGHT + LANE_GAP)
      expect(singleExecFirstNodeY - singlePlanningLastRowY).toBe(180)

      // Multi-row lane N (6 stages in planning wraps into 2 rows with MAX_PER_ROW = 5)
      const multiRowLayout = buildFlowLayout({
        lanes: {
          planning: ["s1", "s2", "s3", "s4", "s5", "s6"],
          execution: ["exec1", "exec2"],
        },
        nodes: {},
        labels,
        defaultPlanningStages: ["s1", "s2", "s3", "s4", "s5", "s6"],
      })
      const multiPlanningLastRowY = multiRowLayout.flowNodes.find((n) => n.id === "s6")!.position.y
      const multiExecFirstNodeY = multiRowLayout.flowNodes.find((n) => n.id === "exec1")!.position.y
      expect(multiExecFirstNodeY - multiPlanningLastRowY).toBe(NODE_HEIGHT + LANE_GAP)
      expect(multiExecFirstNodeY - multiPlanningLastRowY).toBe(180)
    })

    it("wraps rows consistently at MAX_PER_ROW with bottom->top edge handles and ROW_GAP spacing", () => {
      const stages7 = ["s1", "s2", "s3", "s4", "s5", "s6", "s7"]
      const layout = buildFlowLayout({
        lanes: { planning: stages7 },
        nodes: {},
        labels,
        defaultPlanningStages: stages7,
      })

      const s1 = layout.flowNodes.find((n) => n.id === "s1")!
      const s5 = layout.flowNodes.find((n) => n.id === "s5")!
      const s6 = layout.flowNodes.find((n) => n.id === "s6")!
      const s7 = layout.flowNodes.find((n) => n.id === "s7")!

      expect(MAX_PER_ROW).toBe(5)
      expect(s5.position.y).toBe(s1.position.y)
      expect(s6.position.x).toBe(s1.position.x)
      expect(s6.position.y - s1.position.y).toBe(ROW_GAP)
      expect(s7.position.y).toBe(s6.position.y)

      const wrapEdge = layout.flowEdges.find((e) => e.id === "s5->s6")!
      expect(wrapEdge.sourceHandle).toBe("bottom")
      expect(wrapEdge.targetHandle).toBe("top")

      const sameRowEdge1 = layout.flowEdges.find((e) => e.id === "s4->s5")!
      expect(sameRowEdge1.sourceHandle).toBe("right")
      expect(sameRowEdge1.targetHandle).toBe("left")

      const sameRowEdge2 = layout.flowEdges.find((e) => e.id === "s6->s7")!
      expect(sameRowEdge2.sourceHandle).toBe("right")
      expect(sameRowEdge2.targetHandle).toBe("left")
    })

    it("draws git->final-review edge grey even when both stages are completed or an explicit handoff exists", () => {
      const layout = buildFlowLayout({
        lanes: {
          execution: ["implementation", "verification", "git", "final-review"],
        },
        nodes: {
          implementation: { status: "completed" },
          verification: { status: "completed" },
          git: { status: "completed" },
          "final-review": { status: "completed" },
        },
        edges: {
          "git->final-review": "completed",
        },
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
      })

      const gitToReview = layout.flowEdges.find((e) => e.id === "git->final-review")!
      expect(gitToReview.data?.status).toBe("idle")
      expect(gitToReview.animated).toBe(false)

      const edgeHtml = renderToString(
        <svg>
          <HandoffFlowEdge
            id="git->final-review"
            source="git"
            target="final-review"
            sourceX={0}
            sourceY={0}
            targetX={100}
            targetY={0}
            sourcePosition={Position.Right}
            targetPosition={Position.Left}
            data={{ status: "completed", from: "git", to: "final-review" }}
          />
        </svg>
      )
      expect(edgeHtml).toContain("#94a3b8")
      expect(edgeHtml).not.toContain("#10b981")
    })

    it("draws edge between two pending (idle) stages grey even when an explicit completed handoff exists, and paints green only when source stage has run or completed", () => {
      const layout = buildFlowLayout({
        lanes: {
          execution: ["implementation", "verification", "security", "git"],
        },
        nodes: {
          implementation: { status: "completed" },
          verification: { status: "completed" },
          // security and git are both still idle ("Chờ")
        },
        edges: {
          "implementation->verification": "completed",
          "security->git": "completed",
        },
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
      })

      const completedEdge = layout.flowEdges.find((e) => e.id === "implementation->verification")!
      expect(completedEdge.data?.status).toBe("completed")

      const pendingPairEdge = layout.flowEdges.find((e) => e.id === "security->git")!
      expect(pendingPairEdge.data?.status).toBe("idle")

      const pendingEdgeHtml = renderToString(
        <svg>
          <HandoffFlowEdge
            id="security->git"
            source="security"
            target="git"
            sourceX={0}
            sourceY={0}
            targetX={100}
            targetY={0}
            sourcePosition={Position.Right}
            targetPosition={Position.Left}
            data={{ status: "completed", from: "security", to: "git", fromStatus: "idle", toStatus: "idle" }}
          />
        </svg>
      )
      expect(pendingEdgeHtml).toContain("#94a3b8")
      expect(pendingEdgeHtml).not.toContain("#10b981")

      const activeSourceEdgeHtml = renderToString(
        <svg>
          <HandoffFlowEdge
            id="implementation->verification"
            source="implementation"
            target="verification"
            sourceX={0}
            sourceY={0}
            targetX={100}
            targetY={0}
            sourcePosition={Position.Right}
            targetPosition={Position.Left}
            data={{ status: "completed", from: "implementation", to: "verification", fromStatus: "completed", toStatus: "idle" }}
          />
        </svg>
      )
      expect(activeSourceEdgeHtml).toContain("#10b981")
      expect(activeSourceEdgeHtml).not.toContain("#94a3b8")
    })

    it("draws only planning lane when caller passes lanes without execution (plan context)", () => {
      const html = renderToString(
        <FlowCanvas
          lanes={{ planning: ["requirements", "architecture", "planning"] }}
          nodes={{}}
          labels={labels}
          contextKind="request"
        />
      )

      expect(html).toContain('data-testid="lane-title-planning"')
      expect(html).toContain('data-testid="node-requirements"')
      expect(html).not.toContain('data-testid="lane-title-execution"')
      expect(html).not.toContain('data-testid="node-implementation"')
      expect(html).not.toContain('data-testid="lane-title-browser-qa"')
      expect(html).not.toContain('data-testid="lane-title-release"')
    })

    it("draws only execution, browser-qa, and release lanes when contextKind is task with no lanes/events", () => {
      const html = renderToString(
        <FlowCanvas
          nodes={{}}
          labels={labels}
          contextKind="task"
        />
      )

      expect(html).not.toContain('data-testid="lane-title-planning"')
      expect(html).not.toContain('data-testid="node-requirements"')
      expect(html).toContain('data-testid="lane-title-execution"')
      expect(html).toContain('data-testid="node-implementation"')
      expect(html).toContain('data-testid="lane-title-browser-qa"')
      expect(html).toContain('data-testid="lane-title-release"')
    })

    it("omits Browser QA lane and bridges execution directly to push when showBrowserQa is false", () => {
      const html = renderToString(
        <FlowCanvas
          lanes={{ execution: ["implementation", "verification", "git", "final-review"] }}
          nodes={{}}
          labels={labels}
          contextKind="task"
          showBrowserQa={false}
        />
      )

      expect(html).toContain('data-testid="lane-title-execution"')
      expect(html).toContain('data-testid="lane-title-release"')
      expect(html).not.toContain('data-testid="lane-title-browser-qa"')
      expect(html).not.toContain('data-testid="node-browser-qa"')
      expect(html).toMatch(/data-testid="edge-final-review(?:->|-&gt;)push"/)
      expect(html).toContain("min-h-[420px]")
    })

    it("docks FlowDetailsPanel inside the flow frame on the right (>=900px) or below (<900px) with subtle surface and border", () => {
      const html = renderToString(
        <FlowCanvas
          nodes={{ implementation: { status: "running" } }}
          labels={labels}
          initialSelected={{ type: "node", stage: "implementation" }}
        />
      )

      const panelMatch = html.match(/data-testid="flow-details-panel"[^>]*class="([^"]*)"/)
      expect(panelMatch).not.toBeNull()
      expect(panelMatch![1]).not.toContain("absolute")
      expect(panelMatch![1]).toContain("border-t")
      expect(panelMatch![1]).toContain("@min-[900px]/flow:w-[300px]")
      expect(panelMatch![1]).toContain("@min-[900px]/flow:border-l")
      expect(panelMatch![1]).toContain("overflow-y-auto")
      expect(panelMatch![1]).toContain("bg-muted/40")
      expect(html.indexOf('data-testid="flow-details-panel"')).toBeGreaterThan(
        html.indexOf('data-testid="flow-canvas-skeleton"')
      )
    })

    it("caps fitView zoom at 1 and sizes planning-only layout height without forcing fixed inline canvas height", () => {
      expect(FLOW_FIT_VIEW_OPTIONS).toEqual({ maxZoom: 1 })

      const planning3 = buildFlowLayout({
        lanes: { planning: ["requirements", "architecture", "planning"] },
        nodes: {},
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
        contextKind: "request",
      })
      expect(planning3.canvasHeight).toBe(200)

      const planningHtml = renderToString(
        <FlowCanvas
          lanes={{ planning: ["requirements", "architecture", "planning"] }}
          nodes={{}}
          labels={labels}
          contextKind="request"
        />
      )
      expect(planningHtml).toContain("h-full")
      expect(planningHtml).toContain("min-h-[420px]")
      expect(planningHtml).not.toMatch(/style="height:\s*200px/)

      const planning2Rows = buildFlowLayout({
        lanes: { planning: ["s1", "s2", "s3", "s4", "s5", "s6", "s7"] },
        nodes: {},
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
        contextKind: "request",
      })
      expect(planning2Rows.canvasHeight).toBe(340)

      const fullExecution = buildFlowLayout({
        lanes: { execution: ["implementation", "verification", "security", "git", "final-review"] },
        nodes: {},
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
        contextKind: "task",
      })
      expect(fullExecution.canvasHeight).toBe(640)
    })

    it("hides inline FlowDetailsPanel when detailsInline={false}", () => {
      const html = renderToString(
        <FlowCanvas
          nodes={{ requirements: { status: "running" } }}
          labels={labels}
          selected={{ type: "node", stage: "requirements" }}
          detailsInline={false}
        />
      )
      expect(html).not.toContain('data-testid="flow-details-panel"')
    })

    it("keeps FLOW_MIN_ZOOM at 0.6 or above and decides side vs stacked panel layout from container width", () => {
      expect(FLOW_MIN_ZOOM).toBeGreaterThanOrEqual(0.6)
      expect(FLOW_PANEL_SIDE_BREAKPOINT).toBe(900)

      expect(resolveFlowPanelLayout(undefined)).toBe("side")
      expect(resolveFlowPanelLayout(null)).toBe("side")
      expect(resolveFlowPanelLayout(0)).toBe("side")
      expect(resolveFlowPanelLayout(430)).toBe("stacked")
      expect(resolveFlowPanelLayout(720)).toBe("stacked")
      expect(resolveFlowPanelLayout(899)).toBe("stacked")
      expect(resolveFlowPanelLayout(900)).toBe("side")
      expect(resolveFlowPanelLayout(1298)).toBe("side")
    })

    it("renders side-by-side wrapper with flex-1 self-stretch min-h-[420px], h-full canvas, and panel after diagram", () => {
      for (const selected of [null, { type: "node" as const, stage: "implementation" }]) {
        const html = renderToString(
          <FlowCanvas
            nodes={{ implementation: { status: "running" } }}
            labels={labels}
            selected={selected}
          />
        )

        const frameMatch = html.match(/data-testid="flow-frame"[^>]*class="([^"]*)"/)
        expect(frameMatch).not.toBeNull()
        expect(frameMatch![1]).toContain("@container/flow")
        expect(frameMatch![1]).not.toContain("@min-[900px]/flow:flex-row")

        const layoutMatch = html.match(/data-testid="flow-layout"[^>]*class="([^"]*)"/)
        expect(layoutMatch).not.toBeNull()
        expect(layoutMatch![1]).toContain("flex-col")
        expect(layoutMatch![1]).toContain("@min-[900px]/flow:flex-row")
        expect(layoutMatch![1]).toContain("min-h-[420px]")
        expect(layoutMatch![1]).toContain("flex-1")

        const diagramMatch = html.match(/data-testid="flow-diagram-wrapper"[^>]*class="([^"]*)"/)
        expect(diagramMatch).not.toBeNull()
        expect(diagramMatch![1]).toContain("relative")
        expect(diagramMatch![1]).toContain("min-w-0")
        expect(diagramMatch![1]).toContain("flex-1")
        expect(diagramMatch![1]).toContain("self-stretch")
        expect(diagramMatch![1]).toContain("min-h-[420px]")
        expect(diagramMatch![1]).not.toContain("@min-[900px]/flow:min-h-0")

        const rfMatch = html.match(/data-testid="rf__wrapper"[^>]*class="([^"]*)"/)
        expect(rfMatch).not.toBeNull()
        expect(rfMatch![1]).toContain("h-full")
        expect(rfMatch![1]).toContain("w-full")

        const diagramIdx = html.indexOf('data-testid="flow-diagram-wrapper"')
        const rfIdx = html.indexOf('data-testid="rf__wrapper"')
        expect(rfIdx).toBeGreaterThan(diagramIdx)

        const betweenHtml = html.slice(diagramIdx, rfIdx)
        expect(betweenHtml).toContain("h-full")
        expect(betweenHtml).toContain("w-full")
        expect(betweenHtml).not.toContain("@min-[900px]/flow:min-h-0")

        if (selected) {
          const panelIdx = html.indexOf('data-testid="flow-details-panel"')
          expect(panelIdx).toBeGreaterThan(rfIdx)
          const panelMatch = html.match(/data-testid="flow-details-panel"[^>]*class="([^"]*)"/)
          expect(panelMatch).not.toBeNull()
          expect(panelMatch![1]).toContain("@min-[900px]/flow:shrink-0")
          expect(panelMatch![1]).toContain("@min-[900px]/flow:self-stretch")
          expect(panelMatch![1]).toContain("@min-[900px]/flow:border-l")
          expect(panelMatch![1]).toContain("overflow-y-auto")
        }
      }
    })
  })

  describe("Stage status palette and edge colors", () => {
    it("renders distinct accessible styles for all 5 stage statuses in FlowStageNode", () => {
      const renderNode = (status: FlowStageNodeData["status"], isSelected = false) =>
        renderToString(
          <ReactFlowProvider>
            <FlowStageNode
              id="implementation"
              type="stageNode"
              selected={isSelected}
              zIndex={0}
              selectable={true}
              deletable={false}
              draggable={false}
              isConnectable={false}
              positionAbsoluteX={0}
              positionAbsoluteY={0}
              dragging={false}
              data={{
                stage: "implementation",
                stageLabel: "Triển khai code",
                status,
                statusLabel: viLabels.status[status],
                isSelected,
              }}
            />
          </ReactFlowProvider>
        )

      const runningHtml = renderNode("running")
      expect(runningHtml).toContain('data-status="running"')
      expect(runningHtml).toContain("ai-stage-node")
      expect(runningHtml).toContain("bg-teal-50/90")
      expect(runningHtml).toContain("border-2")
      expect(runningHtml).toContain("border-primary")
      expect(runningHtml).toContain('data-testid="running-dots"')
      expect(runningHtml).toContain('data-testid="progress-implementation"')
      expect(runningHtml).toContain('aria-live="polite"')
      expect(runningHtml).toContain("motion-reduce:animate-none")
      expect(runningHtml).toContain("Đang chạy")

      const completedHtml = renderNode("completed")
      expect(completedHtml).toContain('data-status="completed"')
      expect(completedHtml).toContain("bg-emerald-50/90")
      expect(completedHtml).toContain("border-l-4")
      expect(completedHtml).toContain("border-l-emerald-600")
      expect(completedHtml).toContain("Hoàn tất")
      expect(completedHtml).not.toContain('data-testid="running-dots"')
      expect(completedHtml).not.toContain('data-testid="progress-implementation"')
      expect(completedHtml).not.toContain('data-testid="elapsed-implementation"')

      const failedHtml = renderNode("failed")
      expect(failedHtml).toContain("bg-red-50/90")
      expect(failedHtml).toContain("border-2")
      expect(failedHtml).toContain("border-destructive")
      expect(failedHtml).toContain('text-destructive">Triển khai code')
      expect(failedHtml).toContain("Lỗi")

      const blockedHtml = renderNode("blocked")
      expect(blockedHtml).toContain("bg-amber-50/90")
      expect(blockedHtml).toContain("border-dashed")
      expect(blockedHtml).toContain("border-amber-500")
      expect(blockedHtml).toContain("animate-pulse")
      expect(blockedHtml).toContain("motion-reduce:animate-none")
      expect(blockedHtml).toContain("Cần bạn")

      const idleHtml = renderNode("idle")
      expect(idleHtml).toContain("bg-card")
      expect(idleHtml).toContain("border-border")
      expect(idleHtml).toContain("Chờ")

      // Selected node keeps strong focus/selection ring along with status surface
      const selectedFailedHtml = renderNode("failed", true)
      expect(selectedFailedHtml).toContain("ring-2")
      expect(selectedFailedHtml).toContain("ring-primary")
      expect(selectedFailedHtml).toContain("bg-red-50/90")
    })

    it("colors HandoffFlowEdge so incoming edge to running stage shows flowing teal dots while outgoing edge stays idle grey", () => {
      const renderEdge = (
        fromStatus: FlowStageNodeData["status"],
        status: "idle" | "transferring" | "completed" | "failed" = "idle",
        toStatus?: FlowStageNodeData["status"]
      ) =>
        renderToString(
          <svg>
            <HandoffFlowEdge
              id="implementation->verification"
              source="implementation"
              target="verification"
              sourceX={0}
              sourceY={0}
              targetX={100}
              targetY={0}
              sourcePosition={Position.Right}
              targetPosition={Position.Left}
              data={{
                status,
                from: "implementation",
                to: "verification",
                fromStatus,
                toStatus,
              }}
            />
          </svg>
        )

      const completedEdge = renderEdge("completed")
      expect(completedEdge).toContain("#10b981")
      expect(completedEdge).toContain('data-status="completed"')

      const incomingRunningEdge = renderEdge("completed", "idle", "running")
      expect(incomingRunningEdge).toContain("#14b8a6")
      expect(incomingRunningEdge).toContain('data-status="running"')
      expect(incomingRunningEdge).toContain("ai-stage-edge")
      expect(incomingRunningEdge).toContain("stroke-dasharray:2 10")
      expect(incomingRunningEdge).toContain("motion-reduce:animate-none")

      const outgoingRunningEdge = renderEdge("running", "idle", "idle")
      expect(outgoingRunningEdge).toContain("#94a3b8")
      expect(outgoingRunningEdge).toContain('data-status="idle"')
      expect(outgoingRunningEdge).not.toContain("stroke-dasharray")

      const failedEdge = renderEdge("failed")
      expect(failedEdge).toContain("#ef4444")
      expect(failedEdge).toContain('data-status="failed"')

      const blockedEdge = renderEdge("blocked")
      expect(blockedEdge).toContain("#f59e0b")
      expect(blockedEdge).toContain('data-status="blocked"')

      const idleEdge = renderEdge("idle")
      expect(idleEdge).toContain("#94a3b8")
      expect(idleEdge).toContain('data-status="idle"')
    })
  })

  describe("Responsive vertical vs horizontal layout", () => {
    it("renders horizontal orientation by default on SSR and lays out vertically when containerWidth < 720", () => {
      const ssrHtml = renderToString(
        <FlowCanvas
          lanes={{ execution: ["implementation", "verification", "security", "git", "final-review"] }}
          nodes={{}}
          labels={labels}
          contextKind="task"
        />
      )
      expect(ssrHtml).toContain('data-orientation="horizontal"')

      const narrowLayout = buildFlowLayout({
        lanes: { execution: ["implementation", "verification", "security", "git", "final-review"] },
        nodes: {},
        labels,
        defaultPlanningStages: DEFAULT_PLANNING_STAGES,
        contextKind: "task",
        containerWidth: 430,
      })
      expect(narrowLayout.orientation).toBe("vertical")
      const impl = narrowLayout.flowNodes.find((n) => n.id === "implementation")!
      const git = narrowLayout.flowNodes.find((n) => n.id === "git")!
      const browserQa = narrowLayout.flowNodes.find((n) => n.id === "browser-qa")!
      const push = narrowLayout.flowNodes.find((n) => n.id === "push")!
      expect(git.position.x).toBe(impl.position.x)
      expect(git.position.y).toBeGreaterThan(impl.position.y)
      expect(browserQa.position.y).toBeGreaterThan(git.position.y)
      expect(push.position.y).toBeGreaterThan(browserQa.position.y)
      for (const edge of narrowLayout.flowEdges) {
        expect(edge.sourceHandle).toBe("bottom")
        expect(edge.targetHandle).toBe("top")
      }
    })
  })

  describe("Reduced motion support", () => {
    it("pairs every animate-* class on running/blocked nodes, edges, and badges with motion-reduce and defines reduced-motion rules in globals.css", () => {
      const renderedHtml = [
        renderToString(
          <FlowCanvas
            lanes={{ execution: ["implementation", "verification"] }}
            nodes={{
              implementation: { status: "completed" },
              verification: { status: "running", startedAt: "2026-11-29T10:00:00.000Z" },
            }}
            edges={{ "implementation->verification": "transferring" }}
            labels={labels}
            contextKind="task"
          />
        ),
        renderToString(
          <AgentNode
            stage="verification"
            stageLabel="Verification"
            status="running"
            statusLabel="Running"
            startedAt="2026-11-29T10:00:00.000Z"
          />
        ),
        renderToString(
          <AgentNode
            stage="git"
            stageLabel="Git"
            status="blocked"
            statusLabel="Needs you"
          />
        ),
        renderToString(<StatusIndicator status="running" label="Running" />),
        renderToString(<StatusIndicator status="transferring" label="Transferring" />),
        renderToString(<StatusIndicator status="blocked" label="Needs you" />),
        renderToString(
          <svg>
            <HandoffFlowEdge
              id="implementation->verification"
              source="implementation"
              target="verification"
              sourceX={0}
              sourceY={0}
              targetX={100}
              targetY={0}
              sourcePosition={Position.Right}
              targetPosition={Position.Left}
              data={{
                status: "transferring",
                from: "implementation",
                to: "verification",
                fromStatus: "completed",
                toStatus: "running",
              }}
            />
          </svg>
        ),
      ].join("\n")

      const animatedClassAttrs = renderedHtml.match(/class="[^"]*\banimate-[^"]*"/g) ?? []
      expect(animatedClassAttrs.length).toBeGreaterThan(0)
      for (const attr of animatedClassAttrs) {
        expect(attr).toContain("motion-reduce:animate-none")
      }

      const globalsCss = readFileSync(
        path.resolve(process.cwd(), "src/app/globals.css"),
        "utf8"
      )
      const reducedMotionBlocks =
        globalsCss.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\n\}/g) ?? []
      const reducedMotionCss = reducedMotionBlocks.join("\n")

      expect(reducedMotionCss).toContain('.ai-stage-node[data-status="running"]::before')
      expect(reducedMotionCss).toContain('.ai-stage-node[data-status="running"]::after')
      expect(reducedMotionCss).toContain('.ai-stage-node[data-status="running"] .ai-stage-progress-bar')
      expect(reducedMotionCss).toContain(".ai-running-dot")
      expect(reducedMotionCss).toContain('.ai-stage-edge[data-status="running"] .react-flow__edge-path')
      expect(reducedMotionCss).toContain(".react-flow__edge.animated path")
      expect(reducedMotionCss).toContain("animation: none")
    })
  })
})
