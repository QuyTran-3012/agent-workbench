import "server-only"

import path from "node:path"
import { CONTENT_DIR, readContentFile } from "@/modules/engineering-studio/catalog"
import { Quiz, QuizSchema } from "./schema"

export async function loadQuiz(
  lessonId: string,
  rootDir = CONTENT_DIR
): Promise<Quiz | null> {
  const relPath = path.join("quizzes", `${lessonId}.json`)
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
      `Invalid JSON in quiz for lesson "${lessonId}": ${(err as Error).message}`
    )
  }

  const result = QuizSchema.safeParse(parsedJson)
  if (!result.success) {
    const issue = result.error.issues[0]
    const badPath = issue.path.length > 0 ? issue.path.join(".") : "root"
    throw new Error(
      `Invalid quiz schema for lesson "${lessonId}" at ${badPath}: ${issue.message}`
    )
  }

  const quiz = result.data
  if (quiz.lessonId !== lessonId) {
    throw new Error(
      `Quiz lessonId mismatch: expected "${lessonId}", found "${quiz.lessonId}"`
    )
  }

  return quiz
}
