import { describe, expect, it } from "vitest"
import type { PublicQuestion } from "@/modules/engineering-studio/quiz/schema"
import type { QuestionGradeResult } from "@/modules/engineering-studio/quiz/grade"
import {
  canSubmitQuiz,
  getAnsweredCount,
  getCorrectChoiceText,
  getRetryWrongAnswers,
  getUnansweredCount,
  isQuestionAnswered,
} from "./quiz-helpers"

const sampleSingle: PublicQuestion = {
  id: "q1",
  kind: "single",
  prompt: "What is 2 + 2?",
  choices: [
    { choiceId: 0, text: "3" },
    { choiceId: 1, text: "4" },
  ],
}

const sampleTranslate: PublicQuestion = {
  id: "q2",
  kind: "translate",
  promptVi: "Xin chào",
  hint: "Starts with H",
}

const sampleGrammar: PublicQuestion = {
  id: "q3",
  kind: "grammar",
  prompt: "She ___ to school.",
  choices: [
    { choiceId: 0, text: "go" },
    { choiceId: 1, text: "goes" },
  ],
}

describe("quiz-helpers", () => {
  describe("isQuestionAnswered", () => {
    it("handles single choice answers correctly", () => {
      expect(isQuestionAnswered(sampleSingle, undefined)).toBe(false)
      expect(isQuestionAnswered(sampleSingle, null)).toBe(false)
      expect(isQuestionAnswered(sampleSingle, "")).toBe(false)
      expect(isQuestionAnswered(sampleSingle, -1)).toBe(false)
      expect(isQuestionAnswered(sampleSingle, 0)).toBe(true)
      expect(isQuestionAnswered(sampleSingle, 1)).toBe(true)
    })

    it("handles grammar choice answers correctly", () => {
      expect(isQuestionAnswered(sampleGrammar, undefined)).toBe(false)
      expect(isQuestionAnswered(sampleGrammar, 1)).toBe(true)
    })

    it("handles translate answers correctly", () => {
      expect(isQuestionAnswered(sampleTranslate, undefined)).toBe(false)
      expect(isQuestionAnswered(sampleTranslate, "")).toBe(false)
      expect(isQuestionAnswered(sampleTranslate, "   ")).toBe(false)
      expect(isQuestionAnswered(sampleTranslate, "Hello")).toBe(true)
      expect(isQuestionAnswered(sampleTranslate, 123)).toBe(false)
    })
  })

  describe("getAnsweredCount and getUnansweredCount", () => {
    const questions = [sampleSingle, sampleTranslate, sampleGrammar]

    it("counts answered and unanswered correctly", () => {
      const answersEmpty = {}
      expect(getAnsweredCount(questions, answersEmpty)).toBe(0)
      expect(getUnansweredCount(questions, answersEmpty)).toBe(3)

      const answersPartial = { q1: 1, q2: "  " }
      expect(getAnsweredCount(questions, answersPartial)).toBe(1)
      expect(getUnansweredCount(questions, answersPartial)).toBe(2)

      const answersFull = { q1: 1, q2: "Hello", q3: 0 }
      expect(getAnsweredCount(questions, answersFull)).toBe(3)
      expect(getUnansweredCount(questions, answersFull)).toBe(0)
    })
  })

  describe("canSubmitQuiz", () => {
    const questions = [sampleSingle, sampleTranslate]

    it("returns false for empty question list", () => {
      expect(canSubmitQuiz([], {})).toBe(false)
    })

    it("returns false when some questions are unanswered", () => {
      expect(canSubmitQuiz(questions, { q1: 0 })).toBe(false)
    })

    it("returns true when all questions are answered", () => {
      expect(canSubmitQuiz(questions, { q1: 0, q2: "Hello" })).toBe(true)
    })
  })

  describe("getRetryWrongAnswers", () => {
    it("keeps only correct answers and drops wrong answers", () => {
      const results: QuestionGradeResult[] = [
        {
          id: "q1",
          correct: true,
          given: 1,
          correctAnswer: 1,
          explanation: "Good",
        },
        {
          id: "q2",
          correct: false,
          given: "Hi",
          correctAnswer: "Hello",
          explanation: "Wrong",
        },
      ]

      const currentAnswers = { q1: 1, q2: "Hi" }
      const retryAnswers = getRetryWrongAnswers(results, currentAnswers)

      expect(retryAnswers).toEqual({ q1: 1 })
      expect(retryAnswers.q2).toBeUndefined()
    })
  })

  describe("getCorrectChoiceText", () => {
    it("maps choiceId to text for single and grammar questions", () => {
      expect(getCorrectChoiceText(sampleSingle, 1)).toBe("4")
      expect(getCorrectChoiceText(sampleGrammar, 1)).toBe("goes")
      expect(getCorrectChoiceText(sampleSingle, 99)).toBe("99")
    })

    it("returns string answer for translate questions", () => {
      expect(getCorrectChoiceText(sampleTranslate, "Hello")).toBe("Hello")
    })
  })
})
