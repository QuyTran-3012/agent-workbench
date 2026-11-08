import "server-only"

import { readFile, stat } from "node:fs/promises"
import { resolve } from "node:path"

// A fixed server-side path. Never accept a file path from a request.
const graphFile = resolve(process.cwd(), "..", "graphify-out", "graph.html")

function isMissing(error: unknown) {
  return (
    error instanceof Error &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR")
  )
}

export async function hasKnowledgeGraph(): Promise<boolean> {
  try {
    return (await stat(graphFile)).isFile()
  } catch (error) {
    if (isMissing(error)) return false
    throw error
  }
}

export async function readKnowledgeGraph(): Promise<string | null> {
  try {
    return await readFile(graphFile, "utf8")
  } catch (error) {
    if (isMissing(error)) return null
    throw error
  }
}
