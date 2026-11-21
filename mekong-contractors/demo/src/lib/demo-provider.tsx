"use client";

import * as React from "react";
import { ACCOUNTS, createSeedState } from "@/data/seed";
import {
  clearState,
  loadSession,
  loadState,
  saveSession,
  saveState,
} from "./demo-store";
import type { DemoAccount, DemoState } from "./types";

export interface DemoContextValue {
  ready: boolean;
  state: DemoState;
  account: DemoAccount | null;
  signIn(accountId: string): void;
  signOut(): void;
  update(fn: (s: DemoState) => DemoState): void;
  resetDemo(): void;
}

const DemoContext = React.createContext<DemoContextValue | null>(null);

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<DemoState>(createSeedState);
  const [accountId, setAccountId] = React.useState<string | null>(null);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    const storedState = loadState();
    const storedSession = loadSession();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(storedState);
    setAccountId(storedSession);
    setReady(true);
  }, []);

  const account = React.useMemo(() => {
    if (!accountId) {
      return null;
    }
    return ACCOUNTS.find((a) => a.id === accountId) ?? null;
  }, [accountId]);

  const signIn = React.useCallback((newAccountId: string) => {
    setAccountId(newAccountId);
    saveSession(newAccountId);
  }, []);

  const signOut = React.useCallback(() => {
    setAccountId(null);
    saveSession(null);
  }, []);

  const update = React.useCallback((fn: (s: DemoState) => DemoState) => {
    setState((prev) => {
      const next = fn(prev);
      saveState(next);
      return next;
    });
  }, []);

  const resetDemo = React.useCallback(() => {
    clearState();
    saveSession(null);
    setState(createSeedState());
    setAccountId(null);
  }, []);

  const value = React.useMemo<DemoContextValue>(
    () => ({
      ready,
      state,
      account,
      signIn,
      signOut,
      update,
      resetDemo,
    }),
    [ready, state, account, signIn, signOut, update, resetDemo]
  );

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo(): DemoContextValue {
  const context = React.useContext(DemoContext);
  if (!context) {
    throw new Error("useDemo must be used within a DemoProvider");
  }
  return context;
}
