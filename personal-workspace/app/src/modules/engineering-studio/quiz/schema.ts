import { z } from "zod"

export const SingleQuestionSchema = z
  .object({
    id: z.string().min(1, "Question id cannot be empty"),
    kind: z.literal("single"),
    prompt: z.string().min(1, "Prompt cannot be empty"),
    choices: z.array(z.string().min(1, "Choice cannot be empty")).min(2).max(6),
    answer: z.number().int("Answer must be an integer"),
    explanation: z.string().min(1, "Explanation cannot be empty"),
  })
  .refine((q) => q.answer >= 0 && q.answer < q.choices.length, {
    message: "Answer index must be within choices range",
    path: ["answer"],
  })

export const TranslateQuestionSchema = z.object({
  id: z.string().min(1, "Question id cannot be empty"),
  kind: z.literal("translate"),
  promptVi: z.string().min(1, "PromptVi cannot be empty"),
  accepted: z.array(z.string().min(1, "Accepted answer cannot be empty")).min(1),
  hint: z.string().min(1).optional(),
  explanation: z.string().min(1, "Explanation cannot be empty"),
})

export const GrammarQuestionSchema = z
  .object({
    id: z.string().min(1, "Question id cannot be empty"),
    kind: z.literal("grammar"),
    prompt: z.string().min(1, "Prompt cannot be empty"),
    choices: z.array(z.string().min(1, "Choice cannot be empty")).min(2).max(6),
    answer: z.number().int("Answer must be an integer"),
    explanation: z.string().min(1, "Explanation cannot be empty"),
  })
  .refine((q) => q.answer >= 0 && q.answer < q.choices.length, {
    message: "Answer index must be within choices range",
    path: ["answer"],
  })

export const QuestionSchema = z.discriminatedUnion("kind", [
  SingleQuestionSchema,
  TranslateQuestionSchema,
  GrammarQuestionSchema,
])

export const QuizSchema = z
  .object({
    lessonId: z.string().regex(/^\d{2}$/, "Lesson id must match /^\\d{2}$/"),
    title: z.string().min(1, "Title cannot be empty"),
    passScore: z.number().min(0).max(1).default(0.8),
    questions: z.array(QuestionSchema).min(1, "Quiz must contain at least one question"),
  })
  .refine(
    (quiz) => {
      const seen = new Set<string>()
      for (const q of quiz.questions) {
        if (seen.has(q.id)) {
          return false
        }
        seen.add(q.id)
      }
      return true
    },
    {
      message: "Question IDs must be unique within a quiz",
      path: ["questions"],
    }
  )

export type Quiz = z.infer<typeof QuizSchema>
export type QuizQuestion = z.infer<typeof QuestionSchema>

export type PublicChoice = {
  choiceId: number
  text: string
}

export type PublicSingleQuestion = {
  id: string
  kind: "single"
  prompt: string
  choices: PublicChoice[]
}

export type PublicTranslateQuestion = {
  id: string
  kind: "translate"
  promptVi: string
  hint?: string
}

export type PublicGrammarQuestion = {
  id: string
  kind: "grammar"
  prompt: string
  choices: PublicChoice[]
}

export type PublicQuestion =
  | PublicSingleQuestion
  | PublicTranslateQuestion
  | PublicGrammarQuestion

export type PublicQuiz = {
  lessonId: string
  title: string
  passScore: number
  questions: PublicQuestion[]
}

export function toPublicQuiz(quiz: Quiz): PublicQuiz {
  return {
    lessonId: quiz.lessonId,
    title: quiz.title,
    passScore: quiz.passScore,
    questions: quiz.questions.map((q): PublicQuestion => {
      switch (q.kind) {
        case "single":
          return {
            id: q.id,
            kind: "single",
            prompt: q.prompt,
            choices: q.choices.map((text, index) => ({ choiceId: index, text })),
          }
        case "grammar":
          return {
            id: q.id,
            kind: "grammar",
            prompt: q.prompt,
            choices: q.choices.map((text, index) => ({ choiceId: index, text })),
          }
        case "translate":
          return {
            id: q.id,
            kind: "translate",
            promptVi: q.promptVi,
            ...(q.hint !== undefined ? { hint: q.hint } : {}),
          }
      }
    }),
  }
}
