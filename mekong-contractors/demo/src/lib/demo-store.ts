import { createSeedState } from "../data/seed";
import type { DemoState } from "./types";

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const STATE_KEY = "mekong-demo:state:v1";
const SESSION_KEY = "mekong-demo:session:v1";

function resolveStorage(storage?: StorageLike): StorageLike | undefined {
  if (storage) {
    return storage;
  }
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return undefined;
}

export function loadState(storage?: StorageLike): DemoState {
  try {
    const s = resolveStorage(storage);
    if (!s) {
      return createSeedState();
    }
    const raw = s.getItem(STATE_KEY);
    if (!raw) {
      return createSeedState();
    }
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.contractors) ||
      !Array.isArray(parsed.posts) ||
      !Array.isArray(parsed.comments) ||
      !Array.isArray(parsed.verifications) ||
      !Array.isArray(parsed.progress) ||
      !Array.isArray(parsed.demands) ||
      !parsed.favoritesByAccount ||
      typeof parsed.favoritesByAccount !== "object"
    ) {
      return createSeedState();
    }
    return parsed as DemoState;
  } catch {
    return createSeedState();
  }
}

export function saveState(state: DemoState, storage?: StorageLike): void {
  try {
    const s = resolveStorage(storage);
    if (!s) {
      return;
    }
    s.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Silently ignore storage errors (quota exceeded, private mode blocked, etc.)
  }
}

export function clearState(storage?: StorageLike): void {
  try {
    const s = resolveStorage(storage);
    if (!s) {
      return;
    }
    s.removeItem(STATE_KEY);
  } catch {
    // Silently ignore storage errors
  }
}

export function loadSession(storage?: StorageLike): string | null {
  try {
    const s = resolveStorage(storage);
    if (!s) {
      return null;
    }
    const raw = s.getItem(SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.accountId === "string") {
      return parsed.accountId;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(
  accountId: string | null,
  storage?: StorageLike
): void {
  try {
    const s = resolveStorage(storage);
    if (!s) {
      return;
    }
    if (accountId === null) {
      s.removeItem(SESSION_KEY);
    } else {
      s.setItem(SESSION_KEY, JSON.stringify({ accountId }));
    }
  } catch {
    // Silently ignore storage errors
  }
}
