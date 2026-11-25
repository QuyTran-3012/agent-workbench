import { describe, expect, it } from "vitest"
import { gradeQuiz, normalizeTranslation } from "./grade"
import type { Quiz } from "./schema"

describe("Quiz Grader - normalizeTranslation", () => {
  it("converts to NFC, lowercase, and trims", () => {
    expect(normalizeTranslation("  DATABASE  ")).toBe("database")
    // Unicode decomposed vs composed
    const decomposed = "e\u0301" // é decomposed
    expect(normalizeTranslation(decomposed)).toBe("é")
  })

  it("collapses multiple whitespaces", () => {
    expect(normalizeTranslation("distributed    relational   database")).toBe(
      "distributed relational database"
    )
  })

  it("strips trailing . ! ?", () => {
    expect(normalizeTranslation("Distributed database.")).toBe("distributed database")
    expect(normalizeTranslation("Distributed database!")).toBe("distributed database")
    expect(normalizeTranslation("Distributed database?")).toBe("distributed database")
    expect(normalizeTranslation("Distributed database!?!.")).toBe("distributed database")
  })

  it("strips leading 'a ', 'an ', and 'the '", () => {
    expect(normalizeTranslation("A distributed database")).toBe("distributed database")
    expect(normalizeTranslation("An in-memory cache")).toBe("in-memory cache")
    expect(normalizeTranslation("The relational database")).toBe("relational database")
  })

  it("does not strip words starting with a/an/the without trailing whitespace", () => {
    expect(normalizeTranslation("theatre")).toBe("theatre")
    expect(normalizeTranslation("anonymous")).toBe("anonymous")
    expect(normalizeTranslation("apple")).toBe("apple")
  })

  it("combines normalization rules properly", () => {
    expect(normalizeTranslation("   The   Distributed   Database!  ")).toBe(
      "distributed database"
    )
    expect(normalizeTranslation("A   primary key? ")).toBe("primary key")
  })
})

describe("Quiz Grader - gradeQuiz", () => {
  const sampleQuiz: Quiz = {
    lessonId: "01",
    title: "Lesson 01 Quiz",
    passScore: 0.7,
    questions: [
      {
        id: "q_single",
        kind: "single",
        prompt: "What is an index?",
        choices: ["Data structure", "Language", "Protocol"],
        answer: 0,
        explanation: "An index is a data structure.",
      },
      {
        id: "q_translate",
        kind: "translate",
        promptVi: "Hệ thống phân tán",
        accepted: ["Distributed system", "A distributed system"],
        hint: "Starts with distributed",
        explanation: "Distributed system is correct.",
      },
      {
        id: "q_grammar",
        kind: "grammar",
        prompt: "We ___ multiple servers yesterday.",
        choices: ["deploy", "deployed", "deploying"],
        answer: 1,
        explanation: "Yesterday requires simple past tense 'deployed'.",
      },
    ],
  }

  it("grades all kinds correctly when answers are all correct", () => {
    const answers = {
      q_single: 0,
      q_translate: "the distributed system.",
      q_grammar: 1,
    }

    const result = gradeQuiz(sampleQuiz, answers)

    expect(result.total).toBe(3)
    expect(result.correct).toBe(3)
    expect(result.score).toBe(1)
    expect(result.passed).toBe(true)
    expect(result.results).toHaveLength(3)

    expect(result.results[0]).toEqual({
      id: "q_single",
      correct: true,
      given: 0,
      correctAnswer: 0,
      explanation: "An index is a data structure.",
    })

    expect(result.results[1]).toEqual({
      id: "q_translate",
      correct: true,
      given: "the distributed system.",
      correctAnswer: "Distributed system",
      explanation: "Distributed system is correct.",
    })

    expect(result.results[2]).toEqual({
      id: "q_grammar",
      correct: true,
      given: 1,
      correctAnswer: 1,
      explanation: "Yesterday requires simple past tense 'deployed'.",
    })
  })

  it("supports string numeric choice id for single and grammar", () => {
    const answers = {
      q_single: "0",
      q_translate: "Distributed system",
      q_grammar: "1",
    }

    const result = gradeQuiz(sampleQuiz, answers)
    expect(result.correct).toBe(3)
    expect(result.passed).toBe(true)
  })

  it("handles missing answers as wrong", () => {
    const answers = {
      q_single: 0,
      // q_translate is missing
      // q_grammar is missing
    }

    const result = gradeQuiz(sampleQuiz, answers)

    expect(result.total).toBe(3)
    expect(result.correct).toBe(1)
    expect(result.score).toBeCloseTo(1 / 3)
    expect(result.passed).toBe(false) // 0.33 < 0.7

    expect(result.results[1].correct).toBe(false)
    expect(result.results[1].given).toBeNull()

    expect(result.results[2].correct).toBe(false)
    expect(result.results[2].given).toBeNull()
  })

  it("ignores unknown keys in answers", () => {
    const answers = {
      q_single: 0,
      q_translate: "Distributed system",
      q_grammar: 1,
      extra_key_1: "should be ignored",
      another_random_key: 12345,
    }

    const result = gradeQuiz(sampleQuiz, answers)
    expect(result.total).toBe(3)
    expect(result.correct).toBe(3)
    expect(result.score).toBe(1)
    expect(result.passed).toBe(true)
    expect(result.results.map((r) => r.id)).toEqual(["q_single", "q_translate", "q_grammar"])
  })

  it("calculates score and passed based on quiz passScore threshold", () => {
    // 2 out of 3 = 0.6667
    const answers = {
      q_single: 0,
      q_translate: "wrong translation",
      q_grammar: 1,
    }

    const result = gradeQuiz(sampleQuiz, answers)
    expect(result.correct).toBe(2)
    expect(result.score).toBeCloseTo(2 / 3)
    expect(result.passed).toBe(false) // 2/3 (0.6667) < 0.7

    // If quiz passScore is 0.6, 2/3 should pass
    const lenientQuiz: Quiz = { ...sampleQuiz, passScore: 0.6 }
    const lenientResult = gradeQuiz(lenientQuiz, answers)
    expect(lenientResult.passed).toBe(true) // 2/3 (0.6667) >= 0.6
  })
})
