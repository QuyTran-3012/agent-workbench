"use client";

import { useCallback, useEffect, useReducer, useState } from "react";
import type { LabAction, LabState } from "@/modules/engineering-studio/lab/engine";
import { createLabState, reduceLab } from "@/modules/engineering-studio/lab/engine";
import type { LabManifest } from "@/modules/engineering-studio/lab/manifest";

export type LabDispatchAction =
  | LabAction
  | { type: LabAction["type"]; now?: number }
  | LabAction["type"];

export interface UseLabRunReturn {
  state: LabState;
  dispatch: (action: LabDispatchAction) => void;
  stepMode: boolean;
  setStepMode: React.Dispatch<React.SetStateAction<boolean>>;
  selectedNodeId: string | null;
  setSelectedNodeId: React.Dispatch<React.SetStateAction<string | null>>;
}

export function useLabRun(manifest: LabManifest): UseLabRunReturn {
  const [state, rawDispatch] = useReducer(
    (s: LabState, a: LabAction) => reduceLab(manifest, s, a),
    manifest,
    createLabState
  );

  const [stepMode, setStepMode] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const dispatch = useCallback((action: LabDispatchAction) => {
    if (typeof action === "string") {
      rawDispatch({ type: action, now: Date.now() });
    } else {
      rawDispatch({
        type: action.type,
        now: action.now ?? Date.now(),
      });
    }
  }, []);

  useEffect(() => {
    if (state.status !== "running" || stepMode) {
      return;
    }

    const intervalId = setInterval(() => {
      dispatch({ type: "tick" });
    }, 900);

    return () => {
      clearInterval(intervalId);
    };
  }, [state.status, stepMode, dispatch]);

  return {
    state,
    dispatch,
    stepMode,
    setStepMode,
    selectedNodeId,
    setSelectedNodeId,
  };
}
