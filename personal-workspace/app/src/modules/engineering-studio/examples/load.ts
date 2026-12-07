import "server-only"

import path from "node:path"
import { CONTENT_DIR, readContentFile } from "@/modules/engineering-studio/catalog"
import { ExamplesFile, ExamplesFileSchema } from "./schema"

export async function loadExamples(
  lessonId: string,
  rootDir = CONTENT_DIR
): Promise<ExamplesFile | null> {
  const relPath = path.join("examples", `${lessonId}.json`)
  let raw: string
  try {
    raw = await readContentFile(relPath, rootDir)
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      return null
    }
    throw err
  }

  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(raw)
  } catch (err) {
    throw new Error(
      `Invalid JSON in examples for lesson "${lessonId}": ${(err as Error).message}`
    )
  }

  const result = ExamplesFileSchema.safeParse(parsedJson)
  if (!result.success) {
    const issue = result.error.issues[0]
    const badPath = issue.path.length > 0 ? issue.path.join(".") : "root"
    throw new Error(
      `Invalid examples schema for lesson "${lessonId}" at ${badPath}: ${issue.message}`
    )
  }

  const file = result.data
  if (file.lessonId !== lessonId) {
    throw new Error(
      `Examples lessonId mismatch: expected "${lessonId}", found "${file.lessonId}"`
    )
  }

  return file
}
