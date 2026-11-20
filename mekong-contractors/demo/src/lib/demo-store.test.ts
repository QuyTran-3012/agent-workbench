import { describe, expect, it } from "vitest";
import {
  clearState,
  loadSession,
  loadState,
  saveSession,
  saveState,
  type StorageLike,
} from "./demo-store";
import { createSeedState } from "../data/seed";
import type { DemoState } from "./types";

function createMockStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

describe("demo-store", () => {
  describe("loadState", () => {
    it("returns fresh seed state when storage is empty", () => {
      const storage = createMockStorage();
      const state = loadState(storage);
      expect(state.version).toBe(1);
      expect(state.contractors.length).toBe(4);
    });

    it("returns seed state when JSON is malformed", () => {
      const storage = createMockStorage({
        "mekong-demo:state:v1": "{ corrupted json ...",
      });
      const state = loadState(storage);
      expect(state.version).toBe(1);
      expect(state.contractors.length).toBe(4);
    });

    it("returns seed state when version is not 1 or missing required fields", () => {
      const storage = createMockStorage({
        "mekong-demo:state:v1": JSON.stringify({ version: 2, contractors: [] }),
      });
      const state = loadState(storage);
      expect(state.version).toBe(1);
      expect(state.contractors.length).toBe(4);
    });

    it("returns seed state and does not throw when getItem throws", () => {
      const faultyStorage: StorageLike = {
        getItem: () => {
          throw new Error("QuotaExceeded or SecurityError in private mode");
        },
        setItem: () => {},
        removeItem: () => {},
      };
      expect(() => loadState(faultyStorage)).not.toThrow();
      const state = loadState(faultyStorage);
      expect(state.version).toBe(1);
    });
  });

  describe("saveState & clearState", () => {
    it("round-trips state with saveState and loadState", () => {
      const storage = createMockStorage();
      const customState: DemoState = {
        ...createSeedState(),
        contractors: [],
      };
      saveState(customState, storage);
      const loaded = loadState(storage);
      expect(loaded.contractors).toEqual([]);
      expect(loaded.version).toBe(1);
    });

    it("does not throw when setItem throws an error", () => {
      const faultyStorage: StorageLike = {
        getItem: () => null,
        setItem: () => {
          throw new Error("Disk full / SecurityError");
        },
        removeItem: () => {},
      };
      expect(() => saveState(createSeedState(), faultyStorage)).not.toThrow();
    });

    it("returns seed after clearState is called", () => {
      const storage = createMockStorage();
      saveState({ ...createSeedState(), contractors: [] }, storage);
      expect(loadState(storage).contractors.length).toBe(0);

      clearState(storage);
      expect(loadState(storage).contractors.length).toBe(4);
    });
  });

  describe("loadSession & saveSession", () => {
    it("round-trips account session ID", () => {
      const storage = createMockStorage();
      expect(loadSession(storage)).toBeNull();

      saveSession("cus-lan", storage);
      expect(loadSession(storage)).toBe("cus-lan");
    });

    it("removes session when accountId is null", () => {
      const storage = createMockStorage();
      saveSession("acc-admin", storage);
      expect(loadSession(storage)).toBe("acc-admin");

      saveSession(null, storage);
      expect(loadSession(storage)).toBeNull();
    });

    it("handles storage errors safely in session operations", () => {
      const faultyStorage: StorageLike = {
        getItem: () => {
          throw new Error("Storage blocked");
        },
        setItem: () => {
          throw new Error("Storage blocked");
        },
        removeItem: () => {
          throw new Error("Storage blocked");
        },
      };
      expect(() => saveSession("test", faultyStorage)).not.toThrow();
      expect(loadSession(faultyStorage)).toBeNull();
      expect(() => saveSession(null, faultyStorage)).not.toThrow();
    });
  });
});
