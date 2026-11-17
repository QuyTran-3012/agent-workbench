export type KnowledgeGraphViewId =
  | "graph"
  | "arch-context"
  | "arch-container"
  | "erd-access"
  | "erd-prompts"
  | "erd-studio"
  | "erd-tasks"
  | "lifecycle-studio-job"
  | "lifecycle-studio-video"
  | "lifecycle-task"
  | "seq-crawl-sse"
  | "seq-create-video"

export type KnowledgeGraphKind = "graphify" | "archify"

export interface KnowledgeGraphViewDefinition {
  id: KnowledgeGraphViewId
  filename: string
  kind: KnowledgeGraphKind
  defaultTitleVi: string
  defaultTitleEn: string
}

export const DEFAULT_KNOWLEDGE_GRAPH_VIEW: KnowledgeGraphViewId = "graph"

export const KNOWLEDGE_GRAPH_VIEWS: readonly KnowledgeGraphViewDefinition[] = [
  {
    id: "graph",
    filename: "graph.html",
    kind: "graphify",
    defaultTitleVi: "Đồ thị code",
    defaultTitleEn: "Code graph",
  },
  {
    id: "arch-context",
    filename: "arch-context.html",
    kind: "archify",
    defaultTitleVi: "Tổng quan hệ thống",
    defaultTitleEn: "System context",
  },
  {
    id: "arch-container",
    filename: "arch-container.html",
    kind: "archify",
    defaultTitleVi: "Thành phần hệ thống",
    defaultTitleEn: "System containers",
  },
  {
    id: "erd-access",
    filename: "erd-access.html",
    kind: "archify",
    defaultTitleVi: "Dữ liệu & phân quyền",
    defaultTitleEn: "Access & permissions",
  },
  {
    id: "erd-prompts",
    filename: "erd-prompts.html",
    kind: "archify",
    defaultTitleVi: "Dữ liệu Prompt",
    defaultTitleEn: "Prompt data",
  },
  {
    id: "erd-studio",
    filename: "erd-studio.html",
    kind: "archify",
    defaultTitleVi: "Dữ liệu Studio",
    defaultTitleEn: "Studio data",
  },
  {
    id: "erd-tasks",
    filename: "erd-tasks.html",
    kind: "archify",
    defaultTitleVi: "Dữ liệu Tasks",
    defaultTitleEn: "Tasks data",
  },
  {
    id: "lifecycle-studio-job",
    filename: "lifecycle-studio-job.html",
    kind: "archify",
    defaultTitleVi: "Vòng đời job Studio",
    defaultTitleEn: "Studio job lifecycle",
  },
  {
    id: "lifecycle-studio-video",
    filename: "lifecycle-studio-video.html",
    kind: "archify",
    defaultTitleVi: "Vòng đời video Studio",
    defaultTitleEn: "Studio video lifecycle",
  },
  {
    id: "lifecycle-task",
    filename: "lifecycle-task.html",
    kind: "archify",
    defaultTitleVi: "Vòng đời task",
    defaultTitleEn: "Task lifecycle",
  },
  {
    id: "seq-crawl-sse",
    filename: "seq-crawl-sse.html",
    kind: "archify",
    defaultTitleVi: "Luồng crawl & SSE",
    defaultTitleEn: "Crawl & SSE flow",
  },
  {
    id: "seq-create-video",
    filename: "seq-create-video.html",
    kind: "archify",
    defaultTitleVi: "Luồng tạo video",
    defaultTitleEn: "Video creation flow",
  },
] as const

export const KNOWLEDGE_GRAPH_VIEW_MAP: Record<
  KnowledgeGraphViewId,
  KnowledgeGraphViewDefinition
> = Object.fromEntries(
  KNOWLEDGE_GRAPH_VIEWS.map((view) => [view.id, view])
) as Record<KnowledgeGraphViewId, KnowledgeGraphViewDefinition>

export function isKnowledgeGraphViewId(
  id: unknown
): id is KnowledgeGraphViewId {
  return (
    typeof id === "string" &&
    Object.prototype.hasOwnProperty.call(KNOWLEDGE_GRAPH_VIEW_MAP, id)
  )
}

export function parseKnowledgeGraphViewId(
  id: unknown,
  fallback: KnowledgeGraphViewId = DEFAULT_KNOWLEDGE_GRAPH_VIEW
): KnowledgeGraphViewId {
  return isKnowledgeGraphViewId(id) ? id : fallback
}
