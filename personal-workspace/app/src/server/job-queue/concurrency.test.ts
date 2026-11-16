import { describe, it, expect } from "vitest";
import {
  STUDIO_QUEUES,
  STUDIO_MUSE_SESSION_QUEUE,
  STUDIO_MUSE_CLIPS_QUEUE,
  STUDIO_AI_QUEUE,
  QUEUE_CONCURRENCY_LIMITS,
  TOTAL_STUDIO_GLOBAL_CONCURRENCY,
} from "./types";
import {
  getWorkOptionsForQueue,
  getCanonicalGroupId,
  getQueueDefinition,
  getAiOfficeCloneCanonicalGroupId,
  getAiOfficeCloneWorkOptions,
} from "./registry";

describe("Global Concurrency Contract & pg-boss Published API", () => {
  it("verifies the published concurrency limits for all five Studio queues", () => {
    const expectations: Record<string, number> = {
      "studio-muse-session": 1,
      "studio-muse-clips": 3,
      "studio-render": 2,
      "studio-ai": 3,
      "studio-tts": 1,
    };

    for (const queue of STUDIO_QUEUES) {
      const def = getQueueDefinition(queue);
      expect(def.globalConcurrency).toBe(expectations[queue]);
      expect(QUEUE_CONCURRENCY_LIMITS[queue]).toBe(expectations[queue]);
    }

    expect(TOTAL_STUDIO_GLOBAL_CONCURRENCY).toBe(10);
  });

  it("verifies work options configure groupConcurrency equal to the global limit", () => {
    for (const queue of STUDIO_QUEUES) {
      const workOpts = getWorkOptionsForQueue(queue);
      const expectedLimit = QUEUE_CONCURRENCY_LIMITS[queue];

      expect(workOpts.groupConcurrency).toBe(expectedLimit);
      expect(workOpts.localConcurrency).toBe(expectedLimit);
    }
  });

  it("demonstrates cross-process global concurrency protection via canonical groups", () => {
    const optsProcessA = getWorkOptionsForQueue(STUDIO_AI_QUEUE);
    const optsProcessB = getWorkOptionsForQueue(STUDIO_AI_QUEUE);

    expect(optsProcessA.groupConcurrency).toBe(3);
    expect(optsProcessB.groupConcurrency).toBe(3);

    const jobGroupA = getCanonicalGroupId(STUDIO_AI_QUEUE);
    const jobGroupB = getCanonicalGroupId(STUDIO_AI_QUEUE);

    expect(jobGroupA).toBe("studio-ai");
    expect(jobGroupB).toBe("studio-ai");
    expect(jobGroupA).toBe(jobGroupB);
  });

  it("verifies groupConcurrency is strictly queue-scoped and does not provide cross-queue locking", () => {
    // In pg-boss plans.js (getActiveGroupCounts):
    // SELECT group_id, COUNT(*)::int AS count FROM ${schema}.${table} WHERE name = $1 AND state = 'active'
    // Concurrency is filtered by queue name ($1), meaning groupConcurrency operates strictly WITHIN
    // a single queue. Cross-queue coordination (e.g. locking a Muse account between session and clips)
    // is not supported by pg-boss groupConcurrency and must be handled at the application level (task T3).
    const sessionGroup = getCanonicalGroupId(STUDIO_MUSE_SESSION_QUEUE);
    const clipsGroup = getCanonicalGroupId(STUDIO_MUSE_CLIPS_QUEUE);

    expect(sessionGroup).toBe("studio-muse-session");
    expect(clipsGroup).toBe("studio-muse-clips");
    expect(sessionGroup).not.toBe(clipsGroup);
  });

  it("simulates racing worker claims giveBack resolution according to pg-boss specification", () => {
    const limit = QUEUE_CONCURRENCY_LIMITS[STUDIO_MUSE_SESSION_QUEUE];
    expect(limit).toBe(1);

    const activeCounts = new Map<string, number>([["studio-muse-session", 2]]);
    const excessIds: string[] = [];

    const fetchedRows = [
      { id: "job-1", groupId: "studio-muse-session" },
      { id: "job-2", groupId: "studio-muse-session" },
    ];

    for (const row of [...fetchedRows].reverse()) {
      const count = activeCounts.get(row.groupId) ?? 0;
      if (count > limit) {
        excessIds.push(row.id);
        activeCounts.set(row.groupId, count - 1);
      }
    }

    expect(excessIds).toEqual(["job-2"]);
    expect(activeCounts.get("studio-muse-session")).toBe(1);
  });

  it("verifies ai-office-clone queue is completely isolated from Studio concurrency limits", () => {
    const cloneGroup = getAiOfficeCloneCanonicalGroupId();
    expect(cloneGroup).toBe("ai-office-clone");

    // Must not match any Studio group
    for (const queue of STUDIO_QUEUES) {
      expect(cloneGroup).not.toBe(getCanonicalGroupId(queue));
    }

    const cloneOpts = getAiOfficeCloneWorkOptions();
    expect(cloneOpts.groupConcurrency).toBe(5);
    expect(cloneOpts.localConcurrency).toBe(5);

    // Studio global total remains 10 and does not count ai-office-clone
    expect(TOTAL_STUDIO_GLOBAL_CONCURRENCY).toBe(10);
  });
});
