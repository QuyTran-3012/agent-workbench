"use client"

import { useCallback, useState, useTransition } from "react"
import { Background, BackgroundVariant, Controls, Handle, Position, ReactFlow, useNodesState, type Edge, type Node, type NodeProps } from "@xyflow/react"
import { Activity, Bot, CheckCircle2, CircleDashed, Code2, FileSearch, GitBranch, Lightbulb, LockKeyhole, Play, ShieldCheck, Sparkles, Terminal, Workflow } from "lucide-react"
import { runDeepSeekDemo } from "@/modules/access/ai-office-demo-action"

type OfficeNode = Node<{ title: string; subtitle: string; kind: string }, "office">

const icons = { planner: Lightbulb, research: FileSearch, developer: Code2, reviewer: ShieldCheck, start: Play, cli: Terminal }

function FlowNode({ data, selected }: NodeProps<OfficeNode>) {
  const Icon = icons[data.kind as keyof typeof icons] ?? Bot
  return <div className={`min-w-48 rounded-xl border bg-[#111423] p-3 text-left text-slate-100 shadow-xl transition-colors ${selected ? "border-violet-400 shadow-[0_0_24px_rgba(139,92,246,.3)]" : "border-[#34354c]"}`}>
    <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-violet-400" />
    <div className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300"><Icon className="size-4" aria-hidden="true" /></span><div><div className="text-sm font-semibold">{data.title}</div><div className="mt-0.5 text-xs text-slate-400">{data.subtitle}</div></div></div>
    <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-violet-400" />
  </div>
}

const nodeTypes = { office: FlowNode }
const edgeStyle = { stroke: "#7463d7", strokeWidth: 1.5 }
const initialEdges: Edge[] = [
  { id: "start-plan", source: "start", target: "planner", type: "smoothstep", style: edgeStyle },
  { id: "plan-research", source: "planner", target: "research", type: "smoothstep", style: edgeStyle },
  { id: "plan-developer", source: "planner", target: "developer", type: "smoothstep", style: edgeStyle },
  { id: "research-review", source: "research", target: "reviewer", type: "smoothstep", style: edgeStyle },
  { id: "developer-review", source: "developer", target: "reviewer", type: "smoothstep", style: edgeStyle },
  { id: "review-cli", source: "reviewer", target: "cli", type: "smoothstep", style: edgeStyle },
]

export function AiOfficeFlow({ vi }: { vi: boolean }) {
  const [apiKey, setApiKey] = useState("")
  const [prompt, setPrompt] = useState(vi ? "Hãy đề xuất ba bước để nghiên cứu một chủ đề video về AI." : "Suggest three steps for researching an AI video topic.")
  const [result, setResult] = useState("")
  const [pending, startTransition] = useTransition()
  const proposed = vi ? "Vai trò đề xuất" : "Proposed role"
  const [nodes, , onNodesChange] = useNodesState<OfficeNode>([
    { id: "start", type: "office", position: { x: 0, y: 160 }, data: { title: vi ? "Nhiệm vụ" : "Task", subtitle: vi ? "Yêu cầu từ bạn" : "Your request", kind: "start" } },
    { id: "planner", type: "office", position: { x: 250, y: 160 }, data: { title: "Planner", subtitle: proposed, kind: "planner" } },
    { id: "research", type: "office", position: { x: 500, y: 65 }, data: { title: "Researcher", subtitle: proposed, kind: "research" } },
    { id: "developer", type: "office", position: { x: 500, y: 255 }, data: { title: "Developer", subtitle: proposed, kind: "developer" } },
    { id: "reviewer", type: "office", position: { x: 750, y: 160 }, data: { title: "Reviewer", subtitle: proposed, kind: "reviewer" } },
    { id: "cli", type: "office", position: { x: 1000, y: 160 }, data: { title: "ModelAPI", subtitle: vi ? "Kết nối thử nghiệm" : "Demo connection", kind: "cli" } },
  ])
  const [selected, setSelected] = useState<OfficeNode | null>(null)
  const selectNode = useCallback((_: React.MouseEvent, node: OfficeNode) => setSelected(node), [])

  return <main className="min-h-full bg-[#090b12] p-4 text-slate-100 md:p-6">
    <div className="mx-auto max-w-[1600px] space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-4"><div><div className="flex items-center gap-2 text-sm font-medium text-violet-300"><Sparkles className="size-4" aria-hidden="true" /> AI Neural Office</div><h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">{vi ? "Không gian điều phối" : "Coordination workspace"}</h1><p className="mt-1 text-sm text-slate-400">{vi ? "Thiết kế và theo dõi cách các agent phối hợp." : "Design and follow how your agents work together."}</p></div><span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1.5 text-xs text-amber-200">{vi ? "Bản xem trước · Chưa kết nối" : "Preview · Not connected"}</span></header>
      <div className="grid gap-3 sm:grid-cols-3">{[{label:vi?"Nhiệm vụ":"Tasks",icon:GitBranch},{label:vi?"Agent đang chạy":"Agents running",icon:Activity},{label:vi?"Chờ duyệt":"Awaiting review",icon:CheckCircle2}].map(({label,icon:Icon})=><div key={label} className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#111420] p-4"><div className="rounded-lg bg-violet-500/15 p-2 text-violet-300"><Icon className="size-5" aria-hidden="true" /></div><div><p className="text-xs text-slate-400">{label}</p><p className="text-lg font-semibold">—</p></div></div>)}</div>
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#10111a]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3"><div className="flex items-center gap-2 text-sm font-medium"><Workflow className="size-4 text-violet-400" aria-hidden="true" />{vi?"Luồng phối hợp mẫu":"Example workflow"}<span className="rounded bg-violet-500/15 px-2 py-1 text-xs text-violet-300">Demo</span></div><p className="text-xs text-slate-400">{vi?"Kéo node · Cuộn để phóng to · Chọn để xem chi tiết":"Drag nodes · Scroll to zoom · Select for details"}</p></div>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_250px]"><div className="h-[460px] min-w-0 bg-[#090a10] md:h-[560px]"><ReactFlow nodes={nodes} edges={initialEdges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onNodeClick={selectNode} onPaneClick={() => setSelected(null)} fitView fitViewOptions={{ padding: 0.2 }} nodesConnectable={false} deleteKeyCode={null} colorMode="dark" proOptions={{ hideAttribution: false }}><Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#292939" /><Controls showInteractive={false} /></ReactFlow></div>
          <aside className="border-t border-white/10 p-5 lg:border-t-0 lg:border-l"><p className="text-xs font-medium text-slate-400">{vi?"CHI TIẾT":"DETAILS"}</p>{selected ? <><div className="mt-5 flex size-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300"><Bot className="size-5" aria-hidden="true" /></div><h2 className="mt-4 text-lg font-semibold">{selected.data.title}</h2><p className="mt-1 text-sm text-slate-400">{selected.data.subtitle}</p><div className="mt-6 border-t border-white/10 pt-4"><p className="text-xs text-slate-400">{vi?"Trạng thái":"Status"}</p><p className="mt-2 flex items-center gap-2 text-sm"><CircleDashed className="size-4 text-slate-400" aria-hidden="true" />{vi?"Chưa cấu hình":"Not configured"}</p></div></> : <div className="mt-8 text-sm leading-6 text-slate-400">{vi?"Chọn một node để xem thông tin vai trò trong luồng mẫu.":"Select a node to inspect its role in the example flow."}</div>}<div className="mt-8 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs leading-5 text-slate-400"><LockKeyhole className="mb-2 size-4 text-violet-300" aria-hidden="true" />{vi?"Sơ đồ chỉ minh họa; thay đổi chưa được lưu.":"This flow is illustrative; changes are not saved."}</div></aside>
        </div>
      </div>
      <section className="rounded-xl border border-white/10 bg-[#111420] p-5"><h2 className="text-lg font-semibold">{vi ? "Chạy thử DeepSeek qua ModelAPI" : "Try DeepSeek via ModelAPI"}</h2><p className="mt-1 text-sm text-slate-400">{vi ? "Gửi một yêu cầu đến ModelAPI với model DeepSeek. Lượt gọi có thể phát sinh phí; khóa chỉ giữ trong trang hiện tại, không được lưu vào ứng dụng." : "Send one request to ModelAPI using a DeepSeek model. Usage may incur charges; the key stays in this page and is not saved by the app."}</p><form className="mt-4 grid gap-4" onSubmit={event => { event.preventDefault(); setResult(""); startTransition(async () => { const response = await runDeepSeekDemo(apiKey, prompt); setResult(response.ok ? response.content : `${vi ? "Không chạy được" : "Request failed"}: ${response.error}`) }) }}><label className="grid gap-2 text-sm">ModelAPI API key<input type="password" autoComplete="off" required maxLength={512} value={apiKey} onChange={event => setApiKey(event.target.value)} className="min-h-11 rounded-lg border border-white/20 bg-[#090b12] px-3 text-white focus-visible:outline-2 focus-visible:outline-violet-400" /></label><label className="grid gap-2 text-sm">{vi ? "Nhiệm vụ demo" : "Demo task"}<textarea required maxLength={2000} rows={3} value={prompt} onChange={event => setPrompt(event.target.value)} className="rounded-lg border border-white/20 bg-[#090b12] p-3 text-white focus-visible:outline-2 focus-visible:outline-violet-400" /></label><button disabled={pending || !apiKey.trim() || !prompt.trim()} type="submit" className="min-h-11 w-fit rounded-lg bg-violet-600 px-5 text-sm font-medium text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50">{pending ? (vi ? "Đang chạy…" : "Running…") : (vi ? "Chạy nhiệm vụ demo" : "Run demo task")}</button></form>{result && <div role="status" className="mt-4 whitespace-pre-wrap rounded-lg border border-white/10 bg-[#090b12] p-4 text-sm leading-6">{result}</div>}</section>
      <p className="text-xs leading-5 text-slate-400">{vi?"Sơ đồ là bản xem trước; yêu cầu demo chạy riêng, chưa điều phối các agent trong sơ đồ.":"The flow is a preview; the demo request runs separately and does not orchestrate the agents shown."}</p>
    </div>
  </main>
}

