import type {
  StepperBar,
  StepperLab,
  StepperMessage,
  StepperStep,
} from "./manifest";

export interface StepperConsoleLine {
  seq: number;
  text: string;
  stepSeq: number;
  isNew: boolean;
}

export interface StepperMessageItem extends StepperMessage {
  stepSeq: number;
  isCurrent: boolean;
}

export interface StepperBarItem extends StepperBar {
  stepSeq: number;
  isNew: boolean;
}

export interface StepperFrame {
  index: number;
  step: StepperStep;
  currentStepSeq: number;
  totalSteps: number;
  isFirst: boolean;
  isLast: boolean;
  panels: Record<string, string[] | Record<string, string> | string>;
  messages: StepperMessageItem[];
  currentState: string | null;
  firedEvent: string | null;
  bars: StepperBarItem[];
  consoleLines: StepperConsoleLine[];
  highlightLines: number[];
}

/**
 * Pure derive helper: computes the visual snapshot state of a StepperLab at step `index`.
 * - Panels carry forward unchanged values from earlier steps.
 * - Messages and bars accumulate up to `index` with flags indicating current/new.
 * - Console accumulates lines with `isNew: true` for the lines emitted at `index`.
 * - State machine tracks current state and the fired event at `index`.
 * - Highlight lines are resolved from `code.highlight[currentStepSeq]`.
 */
export function deriveStepperFrame(
  lab: StepperLab,
  index: number
): StepperFrame {
  const totalSteps = lab.steps.length;
  if (totalSteps === 0) {
    throw new Error("Stepper lab must contain at least one step");
  }

  const clampedIndex = Math.max(0, Math.min(index, totalSteps - 1));
  const currentStep = lab.steps[clampedIndex];

  // 1. Resolved panel snapshot (defaults for kind, carried forward)
  const panels: Record<string, string[] | Record<string, string> | string> = {};
  if (lab.panels) {
    for (const p of lab.panels) {
      if (p.kind === "stack" || p.kind === "queue" || p.kind === "list") {
        panels[p.id] = [];
      } else if (p.kind === "kv") {
        panels[p.id] = {};
      } else if (p.kind === "value") {
        panels[p.id] = "";
      }
    }
  }

  for (let i = 0; i <= clampedIndex; i++) {
    const s = lab.steps[i];
    if (s.panels) {
      for (const [panelId, val] of Object.entries(s.panels)) {
        panels[panelId] = val;
      }
    }
  }

  // 2. Messages so far (sequence view)
  const messages: StepperMessageItem[] = [];
  for (let i = 0; i <= clampedIndex; i++) {
    const s = lab.steps[i];
    if (s.message) {
      messages.push({
        ...s.message,
        stepSeq: s.seq,
        isCurrent: i === clampedIndex,
      });
    }
  }

  // 3. Current state + fired event (state-machine view)
  let currentState: string | null =
    lab.initialState ?? lab.states?.[0]?.id ?? null;
  for (let i = 0; i <= clampedIndex; i++) {
    const s = lab.steps[i];
    if (s.state) {
      currentState = s.state;
    }
  }
  const firedEvent: string | null = currentStep.event ?? null;

  // 4. Bars so far (timeline view)
  const bars: StepperBarItem[] = [];
  for (let i = 0; i <= clampedIndex; i++) {
    const s = lab.steps[i];
    if (s.bars) {
      for (const bar of s.bars) {
        bars.push({
          ...bar,
          stepSeq: s.seq,
          isNew: i === clampedIndex,
        });
      }
    }
  }

  // 5. Cumulative console lines with isNew flag
  const consoleLines: StepperConsoleLine[] = [];
  for (let i = 0; i <= clampedIndex; i++) {
    const s = lab.steps[i];
    if (s.console) {
      for (const text of s.console) {
        consoleLines.push({
          seq: consoleLines.length + 1,
          text,
          stepSeq: s.seq,
          isNew: i === clampedIndex,
        });
      }
    }
  }

  // 6. Highlight lines from code config
  const highlightLines = (
    lab.code?.highlight?.[String(currentStep.seq)] ?? []
  ).slice();

  return {
    index: clampedIndex,
    step: currentStep,
    currentStepSeq: currentStep.seq,
    totalSteps,
    isFirst: clampedIndex === 0,
    isLast: clampedIndex === totalSteps - 1,
    panels,
    messages,
    currentState,
    firedEvent,
    bars,
    consoleLines,
    highlightLines,
  };
}
