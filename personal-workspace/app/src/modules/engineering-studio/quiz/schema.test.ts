import { describe, expect, it } from "vitest"
import {
  QuizSchema,
  toPublicQuiz,
  type Quiz,
} from "./schema"

describe("Quiz Schema", () => {
  const validQuiz: Quiz = {
    lessonId: "01",
    title: "Lesson 01 Quiz",
    passScore: 0.8,
    questions: [
      {
        id: "q1",
        kind: "single",
        prompt: "What is an index?",
        choices: ["A data structure", "A programming language"],
        answer: 0,
        explanation: "An index is a data structure to speed up searches.",
      },
      {
        id: "q2",
        kind: "translate",
        promptVi: "Cơ sở dữ liệu",
        accepted: ["Database", "The database"],
        hint: "Starts with data...",
        explanation: "'Cơ sở dữ liệu' translates to 'Database'.",
      },
      {
        id: "q3",
        kind: "grammar",
        prompt: "She ___ to the conference.",
        choices: ["goes", "go"],
        answer: 0,
        explanation: "Third-person singular takes 'goes'.",
      },
    ],
  }

  it("validates a valid quiz successfully", () => {
    const parsed = QuizSchema.safeParse(validQuiz)
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.passScore).toBe(0.8)
      expect(parsed.data.questions).toHaveLength(3)
    }
  })

  it("applies default passScore of 0.8 when omitted", () => {
    const quizWithoutPassScore = {
      lessonId: validQuiz.lessonId,
      title: validQuiz.title,
      questions: validQuiz.questions,
    }
    const parsed = QuizSchema.safeParse(quizWithoutPassScore)
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.passScore).toBe(0.8)
    }
  })

  it("rejects duplicate question IDs", () => {
    const invalidQuiz = {
      ...validQuiz,
      questions: [
        validQuiz.questions[0],
        {
          ...validQuiz.questions[1],
          id: "q1", // Duplicate of q1
        },
      ],
    }
    const parsed = QuizSchema.safeParse(invalidQuiz)
    expect(parsed.success).toBe(false)
    if (!parsed.success) {
      expect(parsed.error.issues[0].message).toMatch(/unique/i)
    }
  })

  it("rejects answer index out of range for single choice", () => {
    const invalidQuiz = {
      ...validQuiz,
      questions: [
        {
          id: "q1",
          kind: "single" as const,
          prompt: "What is an index?",
          choices: ["Option A", "Option B"],
          answer: 2, // Out of range: choices length is 2 (valid indices: 0, 1)
          explanation: "Explanation",
        },
      ],
    }
    const parsed = QuizSchema.safeParse(invalidQuiz)
    expect(parsed.success).toBe(false)
  })

  it("rejects negative answer index for grammar choice", () => {
    const invalidQuiz = {
      ...validQuiz,
      questions: [
        {
          id: "q1",
          kind: "grammar" as const,
          prompt: "Choose the correct form",
          choices: ["Option A", "Option B"],
          answer: -1,
          explanation: "Explanation",
        },
      ],
    }
    const parsed = QuizSchema.safeParse(invalidQuiz)
    expect(parsed.success).toBe(false)
  })

  it("rejects invalid lessonId format", () => {
    expect(QuizSchema.safeParse({ ...validQuiz, lessonId: "1" }).success).toBe(false)
    expect(QuizSchema.safeParse({ ...validQuiz, lessonId: "001" }).success).toBe(false)
    expect(QuizSchema.safeParse({ ...validQuiz, lessonId: "ab" }).success).toBe(false)
  })

  it("rejects empty questions array", () => {
    expect(QuizSchema.safeParse({ ...validQuiz, questions: [] }).success).toBe(false)
  })

  it("toPublicQuiz strips answer, accepted, and explanation", () => {
    const publicQuiz = toPublicQuiz(validQuiz)

    expect(publicQuiz.lessonId).toBe("01")
    expect(publicQuiz.title).toBe("Lesson 01 Quiz")
    expect(publicQuiz.passScore).toBe(0.8)
    expect(publicQuiz.questions).toHaveLength(3)

    // Check single question
    const q1 = publicQuiz.questions[0]
    expect(q1.kind).toBe("single")
    expect(q1).not.toHaveProperty("answer")
    expect(q1).not.toHaveProperty("explanation")
    if (q1.kind === "single") {
      expect(q1.choices).toEqual([
        { choiceId: 0, text: "A data structure" },
        { choiceId: 1, text: "A programming language" },
      ])
    }

    // Check translate question
    const q2 = publicQuiz.questions[1]
    expect(q2.kind).toBe("translate")
    expect(q2).not.toHaveProperty("accepted")
    expect(q2).not.toHaveProperty("explanation")
    if (q2.kind === "translate") {
      expect(q2.promptVi).toBe("Cơ sở dữ liệu")
      expect(q2.hint).toBe("Starts with data...")
    }

    // Check grammar question
    const q3 = publicQuiz.questions[2]
    expect(q3.kind).toBe("grammar")
    expect(q3).not.toHaveProperty("answer")
    expect(q3).not.toHaveProperty("explanation")
    if (q3.kind === "grammar") {
      expect(q3.choices).toEqual([
        { choiceId: 0, text: "goes" },
        { choiceId: 1, text: "go" },
      ])
    }
  })
})
