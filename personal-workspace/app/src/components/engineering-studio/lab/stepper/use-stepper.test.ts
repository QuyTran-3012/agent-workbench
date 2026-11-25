import { describe, expect, it } from "vitest";
import {
  stepperReducer,
  type StepperState,
} from "./use-stepper";

describe("stepperReducer", () => {
  const initialState: StepperState = {
    index: 0,
    predictAnswers: {},
  };

  it("handles next action when step is revealed", () => {
    const nextState = stepperReducer(initialState, { type: "next" }, 4, true);
    expect(nextState.index).toBe(1);

    const nextState2 = stepperReducer(nextState, { type: "next" }, 4, true);
    expect(nextState2.index).toBe(2);
  });

  it("blocks next action when step is not revealed", () => {
    const unrevealedState = stepperReducer(initialState, { type: "next" }, 4, false);
    expect(unrevealedState.index).toBe(0);
  });

  it("blocks next action at the final step", () => {
    const lastStepState: StepperState = { index: 3, predictAnswers: {} };
    const state = stepperReducer(lastStepState, { type: "next" }, 4, true);
    expect(state.index).toBe(3);
  });

  it("handles prev action and blocks at step 0", () => {
    const step1State: StepperState = { index: 1, predictAnswers: {} };
    const state0 = stepperReducer(step1State, { type: "prev" }, 4, true);
    expect(state0.index).toBe(0);

    const stateBlocked = stepperReducer(state0, { type: "prev" }, 4, true);
    expect(stateBlocked.index).toBe(0);
  });

  it("resets index and predict answers", () => {
    const dirtyState: StepperState = {
      index: 2,
      predictAnswers: { 1: { choiceIndex: 0, skipped: false, answered: true } },
    };
    const resetState = stepperReducer(dirtyState, { type: "reset" }, 4, true);
    expect(resetState.index).toBe(0);
    expect(resetState.predictAnswers).toEqual({});
  });

  it("clamps set_step within valid bounds", () => {
    const stateNegative = stepperReducer(initialState, { type: "set_step", index: -5 }, 4, true);
    expect(stateNegative.index).toBe(0);

    const stateExcess = stepperReducer(initialState, { type: "set_step", index: 99 }, 4, true);
    expect(stateExcess.index).toBe(3);

    const stateValid = stepperReducer(initialState, { type: "set_step", index: 2 }, 4, true);
    expect(stateValid.index).toBe(2);
  });

  it("records predict answer and skip actions", () => {
    const answered = stepperReducer(
      initialState,
      { type: "answer_predict", choiceIndex: 2 },
      4,
      false
    );
    expect(answered.predictAnswers[0]).toEqual({
      choiceIndex: 2,
      skipped: false,
      answered: true,
    });

    const step1: StepperState = { index: 1, predictAnswers: {} };
    const skipped = stepperReducer(step1, { type: "skip_predict" }, 4, false);
    expect(skipped.predictAnswers[1]).toEqual({
      skipped: true,
      answered: true,
    });
  });
});
