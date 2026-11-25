import { z } from "zod"

export const FlowStepSchema = z.object({
  line: z.number().int("Line must be an integer").min(1, "Line must be at least 1").optional(),
  output: z.string().optional(),
  note: z.string().min(1, "Note cannot be empty"),
})

export const RunnableExampleSchema = z.object({
  id: z.string().min(1, "Id cannot be empty"),
  title: z.string().min(1, "Title cannot be empty"),
  description: z.string().optional(),
  language: z.literal("javascript"),
  code: z.string().max(8000, "Code cannot exceed 8000 characters"),
  expectedOutput: z.array(z.string()),
  flow: z.array(FlowStepSchema),
})

export const ExamplesFileSchema = z
  .object({
    lessonId: z.string().regex(/^\d{2}$/, "Lesson id must match /^\\d{2}$/"),
    examples: z.array(RunnableExampleSchema).min(1, "Must contain at least one example"),
  })
  .refine(
    (file) => {
      const seen = new Set<string>()
      for (const ex of file.examples) {
        if (seen.has(ex.id)) {
          return false
        }
        seen.add(ex.id)
      }
      return true
    },
    {
      message: "Example IDs must be unique within a lesson",
      path: ["examples"],
    }
  )

export type FlowStep = z.infer<typeof FlowStepSchema>
export type RunnableExample = z.infer<typeof RunnableExampleSchema>
export type ExamplesFile = z.infer<typeof ExamplesFileSchema>
