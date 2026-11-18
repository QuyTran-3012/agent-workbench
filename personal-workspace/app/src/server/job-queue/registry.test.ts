import { describe, it, expect, vi } from "vitest";
import {
  STUDIO_QUEUES,
  STUDIO_MUSE_SESSION_QUEUE,
  STUDIO_MUSE_CLIPS_QUEUE,
  STUDIO_RENDER_QUEUE,
  STUDIO_AI_QUEUE,
  QUEUE_CONCURRENCY_LIMITS,
  TOTAL_STUDIO_GLOBAL_CONCURRENCY,
  AI_OFFICE_CLONE_QUEUE,
  type StudioQueueName,
} from "./types";
import {
  isStudioQueue,
  getQueueDefinition,
  getCanonicalGroupId,
  getWorkOptionsForQueue,
  registerStudioQueues,
  isAiOfficeCloneQueue,
  getAiOfficeCloneQueueDefinition,
  getAiOfficeCloneCanonicalGroupId,
  getAiOfficeCloneWorkOptions,
  registerAiOfficeCloneQueues,
} from "./registry";
import type { PgBoss } from "pg-boss";

describe("Queue Registry", () => {
  it("defines the exact five studio queues", () => {
    expect(STUDIO_QUEUES).toHaveLength(5);
    expect(STUDIO_QUEUES).toContain("studio-muse-session");
    expect(STUDIO_QUEUES).toContain("studio-muse-clips");
    expect(STUDIO_QUEUES).toContain("studio-render");
    expect(STUDIO_QUEUES).toContain("studio-ai");
    expect(STUDIO_QUEUES).toContain("studio-tts");
  });

  it("enforces exact global concurrency limits 1/3/2/3/1 totaling 10", () => {
    expect(QUEUE_CONCURRENCY_LIMITS[STUDIO_MUSE_SESSION_QUEUE]).toBe(1);
    expect(QUEUE_CONCURRENCY_LIMITS[STUDIO_MUSE_CLIPS_QUEUE]).toBe(3);
    expect(QUEUE_CONCURRENCY_LIMITS[STUDIO_RENDER_QUEUE]).toBe(2);
    expect(QUEUE_CONCURRENCY_LIMITS[STUDIO_AI_QUEUE]).toBe(3);
    expect(TOTAL_STUDIO_GLOBAL_CONCURRENCY).toBe(10);
  });

  it("defines studio-tts with concurrency 1", () => {
    expect(getQueueDefinition("studio-tts").globalConcurrency).toBe(1);
  });

  it("validates queue names with isStudioQueue", () => {
    expect(isStudioQueue("studio-muse-session")).toBe(true);
    expect(isStudioQueue("studio-muse-clips")).toBe(true);
    expect(isStudioQueue("studio-render")).toBe(true);
    expect(isStudioQueue("studio-ai")).toBe(true);
    expect(isStudioQueue("unknown-queue")).toBe(false);
    expect(isStudioQueue("")).toBe(false);
  });

  it("retrieves queue definitions or throws for unknown queues", () => {
    const aiDef = getQueueDefinition("studio-ai");
    expect(aiDef.globalConcurrency).toBe(3);
    expect(aiDef.expireInSeconds).toBe(300);

    expect(() =>
      getQueueDefinition("invalid" as unknown as StudioQueueName)
    ).toThrow(/Unknown studio queue/);
  });

  it("derives fixed canonical group IDs for global concurrency enforcement", () => {
    expect(getCanonicalGroupId("studio-ai")).toBe("studio-ai");
    expect(getCanonicalGroupId("studio-muse-session")).toBe("studio-muse-session");
    expect(getCanonicalGroupId("studio-muse-clips")).toBe("studio-muse-clips");
    expect(getCanonicalGroupId("studio-render")).toBe("studio-render");
  });

  it("generates correct work options with groupConcurrency for distributed workers", () => {
    const sessionOpts = getWorkOptionsForQueue(STUDIO_MUSE_SESSION_QUEUE);
    expect(sessionOpts.groupConcurrency).toBe(1);
    expect(sessionOpts.localConcurrency).toBe(1);

    const clipsOpts = getWorkOptionsForQueue(STUDIO_MUSE_CLIPS_QUEUE);
    expect(clipsOpts.groupConcurrency).toBe(3);
    expect(clipsOpts.localConcurrency).toBe(3);

    const renderOpts = getWorkOptionsForQueue(STUDIO_RENDER_QUEUE);
    expect(renderOpts.groupConcurrency).toBe(2);
    expect(renderOpts.localConcurrency).toBe(2);

    const aiOpts = getWorkOptionsForQueue(STUDIO_AI_QUEUE);
    expect(aiOpts.groupConcurrency).toBe(3);
    expect(aiOpts.localConcurrency).toBe(3);
  });

  it("registers all four queues on pg-boss instance", async () => {
    const createdQueues: Array<{ name: string; options: unknown }> = [];
    const mockBoss = {
      createQueue: vi.fn().mockImplementation(async (name: string, options: unknown) => {
        createdQueues.push({ name, options });
      }),
    } as unknown as PgBoss;

    await registerStudioQueues(mockBoss);

    expect(mockBoss.createQueue).toHaveBeenCalledTimes(5);
    expect(createdQueues.map((q) => q.name)).toEqual([
      "studio-muse-session",
      "studio-muse-clips",
      "studio-render",
      "studio-ai",
      "studio-tts",
    ]);

    const sessionQueue = createdQueues.find(
      (q) => q.name === "studio-muse-session"
    );
    expect((sessionQueue?.options as { expireInSeconds: number }).expireInSeconds).toBe(300);
    expect((sessionQueue?.options as { retryLimit: number }).retryLimit).toBe(2);
  });

  describe("AI Office Clone Queue Registry", () => {
    it("defines the ai-office-clone queue distinctly from Studio queues", () => {
      expect(AI_OFFICE_CLONE_QUEUE).toBe("ai-office-clone");
      expect(isStudioQueue(AI_OFFICE_CLONE_QUEUE)).toBe(false);
      expect(isAiOfficeCloneQueue("ai-office-clone")).toBe(true);
      expect(isAiOfficeCloneQueue("studio-ai")).toBe(false);
    });

    it("configures concurrency and work options for ai-office-clone", () => {
      const def = getAiOfficeCloneQueueDefinition();
      expect(def.name).toBe("ai-office-clone");
      expect(def.globalConcurrency).toBe(5);
      expect(def.retryLimit).toBe(3);
      expect(def.expireInSeconds).toBe(900);

      const workOpts = getAiOfficeCloneWorkOptions();
      expect(workOpts.groupConcurrency).toBe(5);
      expect(workOpts.localConcurrency).toBe(5);

      expect(getAiOfficeCloneCanonicalGroupId()).toBe("ai-office-clone");
    });

    it("registers ai-office-clone and maintenance queues on pg-boss instance", async () => {
      const createdQueues: Array<{ name: string; options: unknown }> = [];
      const mockBoss = {
        createQueue: vi.fn().mockImplementation(async (name: string, options: unknown) => {
          createdQueues.push({ name, options });
        }),
      } as unknown as PgBoss;

      await registerAiOfficeCloneQueues(mockBoss);

      expect(mockBoss.createQueue).toHaveBeenCalledTimes(2);
      expect(createdQueues[0].name).toBe("ai-office-clone");
      expect((createdQueues[0].options as { expireInSeconds: number }).expireInSeconds).toBe(900);
      expect(createdQueues[1].name).toBe("ai-office-clone-maintenance");
      expect((createdQueues[1].options as { expireInSeconds: number }).expireInSeconds).toBe(1800);
    });
  });
});
