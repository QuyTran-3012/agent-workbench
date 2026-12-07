"use client";

import { useCallback, useEffect, useReducer } from "react";
import type { StepperLab } from "@/modules/engineering-studio/lab/manifest";
import {
  deriveStepperFrame,
  type StepperFrame,
} from "@/modules/engineering-studio/lab/stepper";

export interface PredictAnswerState {
  choiceIndex?: number;
  skipped: boolean;
  answered: boolean;
}

export interface StepperState {
  index: number;
  predictAnswers: Record<number, PredictAnswerState>;
}

export type StepperAction =
  | { type: "next" }
  | { type: "prev" }
  | { type: "reset" }
  | { type: "set_step"; index: number }
  | { type: "answer_predict"; choiceIndex: number }
  | { type: "skip_predict" };

/**
 * Pure reducer handling stepper transitions and predict recording.
 */
export function stepperReducer(
  state: StepperState,
  action: StepperAction,
  totalSteps: number,
  isRevealed: boolean
): StepperState {
  switch (action.type) {
    case "next": {
      if (!isRevealed || state.index >= totalSteps - 1) {
        return state;
      }
      return {
        ...state,
        index: state.index + 1,
      };
    }
    case "prev": {
      if (state.index <= 0) {
        return state;
      }
      return {
        ...state,
        index: state.index - 1,
      };
    }
    case "reset": {
      return {
        index: 0,
        predictAnswers: {},
      };
    }
    case "set_step": {
      const clamped = Math.max(0, Math.min(action.index, totalSteps - 1));
      return {
        ...state,
        index: clamped,
      };
    }
    case "answer_predict": {
      return {
        ...state,
        predictAnswers: {
          ...state.predictAnswers,
          [state.index]: {
            choiceIndex: action.choiceIndex,
            skipped: false,
            answered: true,
          },
        },
      };
    }
    case "skip_predict": {
      return {
        ...state,
        predictAnswers: {
          ...state.predictAnswers,
          [state.index]: {
            skipped: true,
            answered: true,
          },
        },
      };
    }
    default:
      return state;
  }
}

export interface UseStepperReturn {
  index: number;
  totalSteps: number;
  isFirst: boolean;
  isLast: boolean;
  isRevealed: boolean;
  frame: StepperFrame;
  predictState?: PredictAnswerState;
  next: () => void;
  prev: () => void;
  reset: () => void;
  setStep: (index: number) => void;
  answerPredict: (choiceIndex: number) => void;
  skipPredict: () => void;
}

export function useStepper(lab: StepperLab): UseStepperReturn {
  const totalSteps = lab.steps.length;

  const [state, dispatch] = useReducer(
    (s: StepperState, a: StepperAction): StepperState => {
      const currentStep = lab.steps[s.index];
      const hasPredict = Boolean(currentStep?.predict);
      const pState = s.predictAnswers[s.index];
      const revealed = !hasPredict || Boolean(pState?.answered || pState?.skipped);
      return stepperReducer(s, a, totalSteps, revealed);
    },
    { index: 0, predictAnswers: {} }
  );

  const currentStep = lab.steps[state.index];
  const hasPredict = Boolean(currentStep?.predict);
  const predictState = state.predictAnswers[state.index];
  const isRevealed = !hasPredict || Boolean(predictState?.answered || predictState?.skipped);

  // Derive frame for the visual view:
  // If not yet revealed and index > 0, learner is predicting what happens at `index`,
  // so the view can show either the state up to `index - 1` before revealing, or the full frame once revealed.
  // When revealed, it shows `index`.
  const frame = deriveStepperFrame(
    lab,
    isRevealed ? state.index : Math.max(0, state.index - 1)
  );

  const next = useCallback(() => dispatch({ type: "next" }), []);
  const prev = useCallback(() => dispatch({ type: "prev" }), []);
  const reset = useCallback(() => dispatch({ type: "reset" }), []);
  const setStep = useCallback(
    (index: number) => dispatch({ type: "set_step", index }),
    []
  );
  const answerPredict = useCallback(
    (choiceIndex: number) => dispatch({ type: "answer_predict", choiceIndex }),
    []
  );
  const skipPredict = useCallback(
    () => dispatch({ type: "skip_predict" }),
    []
  );

  // Keyboard navigation: ArrowLeft, ArrowRight, R
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (isRevealed) {
          next();
        }
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        reset();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [prev, next, reset, isRevealed]);

  return {
    index: state.index,
    totalSteps,
    isFirst: state.index === 0,
    isLast: state.index === totalSteps - 1,
    isRevealed,
    frame,
    predictState,
    next,
    prev,
    reset,
    setStep,
    answerPredict,
    skipPredict,
  };
}
