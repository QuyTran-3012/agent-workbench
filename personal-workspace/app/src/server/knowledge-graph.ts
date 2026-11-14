import "server-only"

import { readFile, stat } from "node:fs/promises"
import { basename, resolve } from "node:path"

import {
  DEFAULT_KNOWLEDGE_GRAPH_VIEW,
  isKnowledgeGraphViewId,
  KNOWLEDGE_GRAPH_VIEW_MAP,
  KNOWLEDGE_GRAPH_VIEWS,
  type KnowledgeGraphViewId,
} from "@/lib/knowledge-graph-views"

function getAppRoot(): string {
  const cwd = process.cwd()
  return basename(cwd) === "app" ? cwd : resolve(cwd, "app")
}

export function getKnowledgeGraphFilePath(viewId: string): string | null {
  if (!isKnowledgeGraphViewId(viewId)) {
    return null
  }

  const appRoot = getAppRoot()
  const def = KNOWLEDGE_GRAPH_VIEW_MAP[viewId]

  if (def.kind === "graphify") {
    return resolve(appRoot, "..", "graphify-out", def.filename)
  }

  return resolve(
    appRoot,
    "..",
    "..",
    "docs",
    "repo-audit",
    "personal-workspace",
    "diagrams",
    def.filename
  )
}

function isMissing(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR")
  )
}

export async function hasKnowledgeGraph(
  viewId: string = DEFAULT_KNOWLEDGE_GRAPH_VIEW
): Promise<boolean> {
  const filePath = getKnowledgeGraphFilePath(viewId)
  if (!filePath) {
    return false
  }

  try {
    return (await stat(filePath)).isFile()
  } catch (error) {
    if (isMissing(error)) return false
    throw error
  }
}

export async function readKnowledgeGraph(
  viewId: string = DEFAULT_KNOWLEDGE_GRAPH_VIEW
): Promise<string | null> {
  const filePath = getKnowledgeGraphFilePath(viewId)
  if (!filePath) {
    return null
  }

  try {
    return await readFile(filePath, "utf8")
  } catch (error) {
    if (isMissing(error)) return null
    throw error
  }
}

export async function getKnowledgeGraphAvailability(): Promise<
  Record<KnowledgeGraphViewId, boolean>
> {
  const entries = await Promise.all(
    KNOWLEDGE_GRAPH_VIEWS.map(async (v) => {
      const available = await hasKnowledgeGraph(v.id)
      return [v.id, available] as const
    })
  )
  return Object.fromEntries(entries) as Record<KnowledgeGraphViewId, boolean>
}
