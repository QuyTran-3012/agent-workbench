"use client"

import { useCallback, useMemo, useState, useTransition } from "react"
import Link from "next/link"
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  useNodesState,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react"
import {
  Activity,
  AlertCircle,
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  FileSearch,
  GitBranch,
  Globe,
  Info,
  Layers,
  Lightbulb,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow,
  type LucideIcon,
} from "lucide-react"
import { runDeepSeekDemo } from "@/modules/access/ai-office-demo-action"
import { CrawlMonitoringSection } from "./ai-office/crawl-monitoring-section"
import {
  formatBatchStatus,
  mapBatchesToFlow,
  type CrawlFlowNodeData,
} from "./ai-office/batch-flow-mapper"
import type { CrawlMonitoringState } from "./ai-office/crawl-monitoring-types"

type OfficeNode = Node<CrawlFlowNodeData, "office">

const demoIcons = {
  planner: Lightbulb,
  research: FileSearch,
  developer: Code2,
  reviewer: ShieldCheck,
  start: Play,
  cli: Terminal,
}

function FlowNode({ data, selected }: NodeProps<OfficeNode>) {
  let Icon: LucideIcon = Bot
  if (data.kind === "batch") {
    Icon = Layers
  } else if (data.kind === "sourceRun") {
    Icon = Globe
  } else if (data.kind === "dispatcher") {
    Icon = Workflow
  } else if (data.kind && data.kind in demoIcons) {
    Icon = demoIcons[data.kind as keyof typeof demoIcons] as LucideIcon
  }

  const statusColor =
    data.status === "completed"
      ? "text-emerald-400"
      : data.status === "running"
      ? "text-blue-400"
      : data.status === "waiting_for_user"
      ? "text-amber-400"
      : data.status === "failed"
      ? "text-rose-400"
      : "text-violet-300"

  return (
    <div
      className={`min-w-52 rounded-xl border bg-[#111423] p-3 text-left text-slate-100 shadow-xl transition-colors ${
        selected
          ? "border-violet-400 shadow-[0_0_24px_rgba(139,92,246,.3)]"
          : "border-[#34354c]"
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-0 !bg-violet-400"
      />
      <div className="flex items-center gap-3">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 ${statusColor}`}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{data.title}</div>
          <div className="mt-0.5 truncate text-xs text-slate-400">
            {data.subtitle}
          </div>
        </div>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-0 !bg-violet-400"
      />
    </div>
  )
}

const nodeTypes = {
  office: FlowNode,
  crawlNode: FlowNode,
}
const edgeStyle = { stroke: "#7463d7", strokeWidth: 1.5 }

const demoInitialEdges: Edge[] = [
  { id: "start-plan", source: "start", target: "planner", type: "smoothstep", style: edgeStyle },
  { id: "plan-research", source: "planner", target: "research", type: "smoothstep", style: edgeStyle },
  { id: "plan-developer", source: "planner", target: "developer", type: "smoothstep", style: edgeStyle },
  { id: "research-review", source: "research", target: "reviewer", type: "smoothstep", style: edgeStyle },
  { id: "developer-review", source: "developer", target: "reviewer", type: "smoothstep", style: edgeStyle },
  { id: "review-cli", source: "reviewer", target: "cli", type: "smoothstep", style: edgeStyle },
]

export function AiOfficeFlow({
  vi,
  crawlMonitoring,
}: {
  vi: boolean
  crawlMonitoring?: CrawlMonitoringState
}) {
  const [apiKey, setApiKey] = useState("")
  const [prompt, setPrompt] = useState(
    vi
      ? "Hãy đề xuất ba bước để nghiên cứu một chủ đề video về AI."
      : "Suggest three steps for researching an AI video topic."
  )
  const [result, setResult] = useState("")
  const [pending, startTransition] = useTransition()

  const hasCrawlData =
    crawlMonitoring?.status === "ready" && crawlMonitoring.batches.length > 0

  const [activeTab, setActiveTab] = useState<"batches" | "demo">(
    hasCrawlData ? "batches" : "demo"
  )

  const proposed = vi ? "Vai trò đề xuất" : "Proposed role"
  const demoNodes: OfficeNode[] = useMemo(
    () => [
      {
        id: "start",
        type: "office",
        position: { x: 0, y: 160 },
        data: {
          id: "start",
          title: vi ? "Nhiệm vụ" : "Task",
          subtitle: vi ? "Yêu cầu từ bạn" : "Your request",
          kind: "dispatcher",
        },
      },
      {
        id: "planner",
        type: "office",
        position: { x: 250, y: 160 },
        data: { id: "planner", title: "Planner", subtitle: proposed, kind: "batch" },
      },
      {
        id: "research",
        type: "office",
        position: { x: 500, y: 65 },
        data: { id: "research", title: "Researcher", subtitle: proposed, kind: "sourceRun" },
      },
      {
        id: "developer",
        type: "office",
        position: { x: 500, y: 255 },
        data: { id: "developer", title: "Developer", subtitle: proposed, kind: "sourceRun" },
      },
      {
        id: "reviewer",
        type: "office",
        position: { x: 750, y: 160 },
        data: { id: "reviewer", title: "Reviewer", subtitle: proposed, kind: "batch" },
      },
      {
        id: "cli",
        type: "office",
        position: { x: 1000, y: 160 },
        data: {
          id: "cli",
          title: "ModelAPI",
          subtitle: vi ? "Kết nối thử nghiệm" : "Demo connection",
          kind: "sourceRun",
        },
      },
    ],
    [proposed, vi]
  )

  const batchesFlow = useMemo(() => {
    if (crawlMonitoring?.status === "ready") {
      return mapBatchesToFlow(crawlMonitoring.batches, vi)
    }
    return mapBatchesToFlow([], vi)
  }, [crawlMonitoring, vi])

  const [currentNodes, , onNodesChange] = useNodesState<OfficeNode>(
    activeTab === "batches"
      ? (batchesFlow.nodes as unknown as OfficeNode[])
      : demoNodes
  )

  const currentEdges = activeTab === "batches" ? batchesFlow.edges : demoInitialEdges

  const [selected, setSelected] = useState<OfficeNode | null>(null)
  const selectNode = useCallback(
    (_: React.MouseEvent, node: OfficeNode) => setSelected(node),
    []
  )

  return (
    <main className="min-h-full bg-[#090b12] p-4 text-slate-100 md:p-6">
      <div className="mx-auto max-w-[1600px] space-y-4">
        {/* Header */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-violet-300">
              <Sparkles className="size-4" aria-hidden="true" /> AI Neural Office
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">
              {vi ? "Không gian điều phối" : "Coordination workspace"}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {vi
                ? "Thiết kế và theo dõi cách các agent phối hợp."
                : "Design and follow how your agents work together."}
            </p>
          </div>
          <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1.5 text-xs text-amber-200">
            {vi ? "Bản xem trước · Chưa kết nối" : "Preview · Not connected"}
          </span>
        </header>

        {/* Quick stat cards */}
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: vi ? "Nhiệm vụ" : "Tasks", icon: GitBranch },
            { label: vi ? "Agent đang chạy" : "Agents running", icon: Activity },
            { label: vi ? "Chờ duyệt" : "Awaiting review", icon: CheckCircle2 },
          ].map(({ label, icon: Icon }) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#111420] p-4"
            >
              <div className="rounded-lg bg-violet-500/15 p-2 text-violet-300">
                <Icon className="size-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs text-slate-400">{label}</p>
                <p className="text-lg font-semibold">—</p>
              </div>
            </div>
          ))}
        </div>

        {/* React Flow Canvas Card */}
        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#10111a]">
          {/* Header with Switcher Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("batches")
                  setSelected(null)
                }}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeTab === "batches"
                    ? "bg-violet-600 text-white"
                    : "bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                <Layers className="size-3.5" aria-hidden="true" />
                <span>{vi ? "Sơ đồ Crawl Batches" : "Crawl Batches Flow"}</span>
                <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px] text-violet-200">
                  {vi ? "Snapshot khi tải trang" : "Snapshot"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("demo")
                  setSelected(null)
                }}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeTab === "demo"
                    ? "bg-violet-600 text-white"
                    : "bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                <Workflow className="size-3.5 text-violet-300" aria-hidden="true" />
                <span>{vi ? "Luồng Agent mẫu" : "Example Workflow"}</span>
                <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px] text-slate-300">
                  Demo
                </span>
              </button>
            </div>

            <p className="text-xs text-slate-400">
              {vi
                ? "Chọn node để xem chi tiết hoặc mở trang batch"
                : "Select node for details or open batch page"}
            </p>
          </div>

          <div className="grid lg:grid-cols-[minmax(0,1fr)_280px]">
            {/* React Flow Viewport */}
            <div className="h-[460px] min-w-0 bg-[#090a10] md:h-[560px]">
              <ReactFlow
                key={activeTab}
                nodes={
                  activeTab === "batches"
                    ? (batchesFlow.nodes as unknown as OfficeNode[])
                    : currentNodes
                }
                edges={currentEdges}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onNodeClick={selectNode}
                onPaneClick={() => setSelected(null)}
                fitView
                fitViewOptions={{ padding: 0.2 }}
                nodesConnectable={false}
                deleteKeyCode={null}
                colorMode="dark"
                proOptions={{ hideAttribution: false }}
              >
                <Background
                  variant={BackgroundVariant.Dots}
                  gap={22}
                  size={1}
                  color="#292939"
                />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>

            {/* Sidebar Inspector / Node Details */}
            <aside className="border-t border-white/10 p-5 lg:border-t-0 lg:border-l space-y-4">
              <p className="text-xs font-semibold tracking-wider text-slate-400">
                {vi ? "CHI TIẾT NODE" : "NODE DETAILS"}
              </p>

              {selected ? (
                <div className="space-y-4">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                    {selected.data.kind === "batch" ? (
                      <Layers className="size-5" aria-hidden="true" />
                    ) : selected.data.kind === "sourceRun" ? (
                      <Globe className="size-5" aria-hidden="true" />
                    ) : selected.data.kind === "dispatcher" ? (
                      <Workflow className="size-5" aria-hidden="true" />
                    ) : (
                      <Bot className="size-5" aria-hidden="true" />
                    )}
                  </div>

                  <div>
                    <h2 className="text-base font-bold">{selected.data.title}</h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {selected.data.subtitle}
                    </p>
                  </div>

                  {selected.data.status && (
                    <div className="border-t border-white/10 pt-3">
                      <p className="text-xs text-slate-400">
                        {vi ? "Trạng thái:" : "Status:"}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
                        {selected.data.status === "completed" && (
                          <CheckCircle2 className="size-4 text-emerald-400" />
                        )}
                        {selected.data.status === "running" && (
                          <Activity className="size-4 text-blue-400 animate-pulse" />
                        )}
                        {selected.data.status === "waiting_for_user" && (
                          <ShieldAlert className="size-4 text-amber-400" />
                        )}
                        {selected.data.status === "failed" && (
                          <AlertCircle className="size-4 text-rose-400" />
                        )}
                        {selected.data.status === "queued" && (
                          <Clock className="size-4 text-slate-400" />
                        )}
                        <span>
                          {formatBatchStatus(selected.data.status, vi)}
                        </span>
                      </p>
                    </div>
                  )}

                  {typeof selected.data.discoveredCount === "number" && (
                    <div className="space-y-1.5 border-t border-white/10 pt-3 text-xs text-slate-300">
                      <div className="flex justify-between">
                        <span className="text-slate-400">
                          {vi ? "Đã phát hiện:" : "Discovered:"}
                        </span>
                        <span className="font-semibold">
                          {selected.data.discoveredCount}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">
                          {vi ? "Đã xử lý:" : "Processed:"}
                        </span>
                        <span className="font-semibold">
                          {selected.data.processedCount ?? 0}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">
                          {vi ? "Mới / Cập nhật:" : "New / Updated:"}
                        </span>
                        <span className="font-semibold text-emerald-400">
                          {selected.data.createdCount ?? 0} /{" "}
                          {selected.data.updatedCount ?? 0}
                        </span>
                      </div>
                      {(selected.data.errorCount ?? 0) > 0 && (
                        <div className="flex justify-between">
                          <span className="text-slate-400">
                            {vi ? "Lỗi:" : "Errors:"}
                          </span>
                          <span className="font-semibold text-rose-400">
                            {selected.data.errorCount}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {selected.data.batchHref && (
                    <div className="border-t border-white/10 pt-3">
                      <Link
                        href={selected.data.batchHref}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white shadow hover:bg-violet-500 transition-colors"
                      >
                        <span>
                          {vi ? "Mở trang đợt crawl" : "Open Batch Details"}
                        </span>
                        <ExternalLink className="size-3.5" />
                      </Link>
                    </div>
                  )}

                  <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs leading-5 text-slate-400">
                    <Info className="mb-1 size-4 text-violet-300" aria-hidden="true" />
                    {vi
                      ? "Dữ liệu sơ đồ là snapshot khi tải trang. Tải lại trang để làm mới hoặc vào trang chi tiết đợt crawl để theo dõi SSE thời gian thực."
                      : "Flow data is a page-load snapshot. Reload page to refresh or visit the batch page for realtime SSE updates."}
                  </div>
                </div>
              ) : (
                <div className="mt-8 text-sm leading-6 text-slate-400">
                  {vi
                    ? "Chọn một node trong sơ đồ để xem trạng thái, tiến độ và mở trang chi tiết."
                    : "Select a node in the flow to inspect status, progress, and open its detail page."}
                  <div className="mt-6 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs leading-5 text-slate-400">
                    <Info className="mb-1 size-4 text-violet-300" aria-hidden="true" />
                    {vi
                      ? "Dữ liệu sơ đồ crawl là snapshot khi tải trang nếu chưa tự cập nhật."
                      : "Crawl flow data is a page-load snapshot if not self-updating."}
                  </div>
                </div>
              )}
            </aside>
          </div>
        </div>

        {/* Live / Snapshot Batch Monitoring Table */}
        <CrawlMonitoringSection monitoring={crawlMonitoring} vi={vi} />

        {/* DeepSeek Demo Section */}
        <section className="rounded-xl border border-white/10 bg-[#111420] p-5">
          <h2 className="text-lg font-semibold">
            {vi ? "Chạy thử DeepSeek qua ModelAPI" : "Try DeepSeek via ModelAPI"}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {vi
              ? "Gửi một yêu cầu đến ModelAPI với model DeepSeek. Lượt gọi có thể phát sinh phí; khóa chỉ giữ trong trang hiện tại, không được lưu vào ứng dụng."
              : "Send one request to ModelAPI using a DeepSeek model. Usage may incur charges; the key stays in this page and is not saved by the app."}
          </p>
          <form
            className="mt-4 grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              setResult("")
              startTransition(async () => {
                const response = await runDeepSeekDemo(apiKey, prompt)
                setResult(
                  response.ok
                    ? response.content
                    : `${vi ? "Không chạy được" : "Request failed"}: ${
                        response.error
                      }`
                )
              })
            }}
          >
            <label className="grid gap-2 text-sm">
              ModelAPI API key
              <input
                type="password"
                autoComplete="off"
                required
                maxLength={512}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                className="min-h-11 rounded-lg border border-white/20 bg-[#090b12] px-3 text-white focus-visible:outline-2 focus-visible:outline-violet-400"
              />
            </label>
            <label className="grid gap-2 text-sm">
              {vi ? "Nhiệm vụ demo" : "Demo task"}
              <textarea
                required
                maxLength={2000}
                rows={3}
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                className="rounded-lg border border-white/20 bg-[#090b12] p-3 text-white focus-visible:outline-2 focus-visible:outline-violet-400"
              />
            </label>
            <button
              disabled={pending || !apiKey.trim() || !prompt.trim()}
              type="submit"
              className="min-h-11 w-fit rounded-lg bg-violet-600 px-5 text-sm font-medium text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending
                ? vi
                  ? "Đang chạy…"
                  : "Running…"
                : vi
                ? "Chạy nhiệm vụ demo"
                : "Run demo task"}
            </button>
          </form>
          {result && (
            <div
              role="status"
              className="mt-4 whitespace-pre-wrap rounded-lg border border-white/10 bg-[#090b12] p-4 text-sm leading-6"
            >
              {result}
            </div>
          )}
        </section>

        <p className="text-xs leading-5 text-slate-400">
          {vi
            ? "Sơ đồ là bản xem trước; yêu cầu demo chạy riêng, chưa điều phối các agent trong sơ đồ."
            : "The flow is a preview; the demo request runs separately and does not orchestrate the agents shown."}
        </p>
      </div>
    </main>
  )
}
