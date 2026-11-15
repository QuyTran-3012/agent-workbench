export const PIPELINES = [
  { id: "ai_muse", enabled: true },
  { id: "philosophy", enabled: true },
  { id: "vietsub", enabled: false },
  { id: "news", enabled: false },
  { id: "blender", enabled: false },
] as const

export type PipelineId = (typeof PIPELINES)[number]["id"]
