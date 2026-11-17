import { describe, it, expect, vi } from "vitest";
import {
  validatePayload,
  enqueueJob,
  enqueueJobInTx,
} from "./producer";
import {
  STUDIO_AI_QUEUE,
  STUDIO_MUSE_SESSION_QUEUE,
  STUDIO_RENDER_QUEUE,
  type StudioAiJobPayload,
  type StudioMuseSessionJobPayload,
  type StudioMuseClipsJobPayload,
  type StudioRenderJobPayload,
  type BaseJobPayload,
  type StudioQueueName,
  type PrismaTransactionLike,
} from "./types";
import type { PgBoss, SendOptions } from "pg-boss";

describe("Job Queue Producer", () => {
  describe("Payload Validation", () => {
    it("validates versioned payloads and rejects malformed payloads", () => {
      expect(() => validatePayload(null as unknown as BaseJobPayload)).toThrow(
        /Job payload cannot be null/
      );
      expect(() =>
        validatePayload({
          payloadVersion: 0,
          jobId: "123",
          createdAt: new Date().toISOString(),
        } as unknown as BaseJobPayload)
      ).toThrow(/Invalid payloadVersion/);
      expect(() =>
        validatePayload({
          payloadVersion: 1,
          jobId: "",
          createdAt: new Date().toISOString(),
        } as unknown as BaseJobPayload)
      ).toThrow(/non-empty string jobId/);
      expect(() =>
        validatePayload({
          payloadVersion: 1,
          jobId: "job-1",
          createdAt: "",
        } as unknown as BaseJobPayload)
      ).toThrow(/ISO string createdAt/);
    });

    it("accepts valid versioned payloads for each Studio queue", () => {
      const aiPayload: StudioAiJobPayload = {
        payloadVersion: 1,
        jobId: "ai-job-1",
        videoId: "vid-123",
        task: "generate",
        generationToken: "gen-tok-1",
        createdAt: new Date().toISOString(),
      };
      expect(() => validatePayload(aiPayload)).not.toThrow();

      const sessionPayload: StudioMuseSessionJobPayload = {
        payloadVersion: 1,
        jobId: "session-job-1",
        accountId: "acc-123",
        action: "login",
        generationToken: "gen-tok-2",
        createdAt: new Date().toISOString(),
      };
      expect(() => validatePayload(sessionPayload)).not.toThrow();

      const clipsPayload: StudioMuseClipsJobPayload = {
        payloadVersion: 1,
        jobId: "clips-job-1",
        accountId: "acc-123",
        videoId: "vid-123",
        sceneIndices: [0, 1, 2],
        generationToken: "gen-tok-3",
        createdAt: new Date().toISOString(),
      };
      expect(() => validatePayload(clipsPayload)).not.toThrow();

      const renderPayload: StudioRenderJobPayload = {
        payloadVersion: 1,
        jobId: "render-job-1",
        videoId: "vid-123",
        compositionId: "comp-456",
        generationToken: "gen-tok-4",
        createdAt: new Date().toISOString(),
      };
      expect(() => validatePayload(renderPayload)).not.toThrow();
    });
  });

  describe("Non-transactional enqueueJob", () => {
    it("enqueues a job with canonical group id for global concurrency enforcement", async () => {
      let sentQueue = "";
      let sentPayload: unknown = null;
      let sentOptions: SendOptions | undefined;

      const mockBoss = {
        send: vi.fn().mockImplementation(async (q: string, data: unknown, opts?: SendOptions) => {
          sentQueue = q;
          sentPayload = data;
          sentOptions = opts;
          return "returned-job-uuid";
        }),
      } as unknown as PgBoss;

      const payload: StudioAiJobPayload = {
        payloadVersion: 1,
        jobId: "ai-job-1",
        videoId: "vid-1",
        task: "generate",
        generationToken: "tok-1",
        createdAt: new Date().toISOString(),
      };

      const result = await enqueueJob(mockBoss, STUDIO_AI_QUEUE, payload);

      expect(result).toBe("returned-job-uuid");
      expect(sentQueue).toBe(STUDIO_AI_QUEUE);
      expect((sentPayload as StudioAiJobPayload).jobId).toBe("ai-job-1");
      expect(sentOptions?.group).toEqual({ id: "studio-ai" });
    });

    it("ensures canonical queue group id is preserved even if caller passes custom group id", async () => {
      let sentOptions: SendOptions | undefined;

      const mockBoss = {
        send: vi.fn().mockImplementation(async (_q: string, _data: unknown, opts?: SendOptions) => {
          sentOptions = opts;
          return "returned-job-uuid";
        }),
      } as unknown as PgBoss;

      const payload: StudioMuseSessionJobPayload = {
        payloadVersion: 1,
        jobId: "sess-1",
        accountId: "acc-muse-99",
        action: "login",
        generationToken: "tok-2",
        createdAt: new Date().toISOString(),
      };

      await enqueueJob(mockBoss, STUDIO_MUSE_SESSION_QUEUE, payload, {
        group: { id: "muse-account-acc-muse-99" },
      });

      expect(sentOptions?.group?.id).toBe("studio-muse-session");
    });

    it("throws when queue name is invalid or pg-boss returns null", async () => {
      const mockBoss = {
        send: vi.fn().mockResolvedValue(null),
      } as unknown as PgBoss;

      const payload = {
        payloadVersion: 1,
        jobId: "j-1",
        createdAt: new Date().toISOString(),
      } as unknown as StudioAiJobPayload;

      await expect(
        enqueueJob(mockBoss, "unknown-queue" as unknown as StudioQueueName, payload)
      ).rejects.toThrow(/Invalid Studio queue name/);

      await expect(
        enqueueJob(mockBoss, STUDIO_RENDER_QUEUE, {
          payloadVersion: 1,
          jobId: "render-1",
          videoId: "v-1",
          compositionId: "c-1",
          generationToken: "g-1",
          createdAt: new Date().toISOString(),
        })
      ).rejects.toThrow(/pg-boss returned null/);
    });
  });

  describe("Transactional Producer (Same-Transaction API)", () => {
    it("enqueues within a Prisma transaction using fromPrisma(tx)", async () => {
      const executedSqls: Array<{ sql: string; values: unknown[] }> = [];

      const mockPrismaTx = {
        $queryRawUnsafe: vi.fn().mockImplementation(async (sql: string, ...values: unknown[]) => {
          executedSqls.push({ sql, values });
          return [{ id: "tx-job-id" }];
        }),
      };

      const mockBoss = {
        send: vi.fn().mockImplementation(async (_q: string, data: unknown, opts: { db: { executeSql: (s: string, v: unknown[]) => Promise<{ rows: Array<{ id: string }> }> } }) => {
          const { rows } = await opts.db.executeSql("INSERT INTO pgboss.job...", [
            JSON.stringify([data]),
          ]);
          return rows[0].id;
        }),
      } as unknown as PgBoss;

      const payload: StudioAiJobPayload = {
        payloadVersion: 1,
        jobId: "tx-ai-job",
        videoId: "vid-tx",
        task: "generate",
        generationToken: "gen-tok-tx",
        createdAt: new Date().toISOString(),
      };

      const jobId = await enqueueJobInTx(
        mockPrismaTx,
        mockBoss,
        STUDIO_AI_QUEUE,
        payload
      );

      expect(jobId).toBe("tx-job-id");
      expect(mockPrismaTx.$queryRawUnsafe).toHaveBeenCalledTimes(1);
      expect(executedSqls[0].sql).toContain("INSERT INTO pgboss.job");
    });

    it("propagates error and aborts when transaction client fails", async () => {
      const mockPrismaTx = {
        $queryRawUnsafe: vi
          .fn()
          .mockRejectedValue(new Error("Prisma transaction aborted")),
      };

      const mockBoss = {
        send: vi.fn().mockImplementation(async (_q: string, _data: unknown, opts: { db: { executeSql: (s: string) => Promise<unknown> } }) => {
          return opts.db.executeSql("INSERT INTO pgboss.job...");
        }),
      } as unknown as PgBoss;

      const payload: StudioAiJobPayload = {
        payloadVersion: 1,
        jobId: "tx-ai-fail",
        videoId: "vid-fail",
        task: "check",
        generationToken: "gen-tok-fail",
        createdAt: new Date().toISOString(),
      };

      await expect(
        enqueueJobInTx(mockPrismaTx, mockBoss, STUDIO_AI_QUEUE, payload)
      ).rejects.toThrow("Prisma transaction aborted");
    });

    it("validates transaction client presence", async () => {
      const mockBoss = {} as PgBoss;
      const payload = {
        payloadVersion: 1,
        jobId: "j-1",
        createdAt: new Date().toISOString(),
      } as unknown as StudioAiJobPayload;

      await expect(
        enqueueJobInTx(null as unknown as PrismaTransactionLike, mockBoss, STUDIO_AI_QUEUE, payload)
      ).rejects.toThrow(/valid Prisma transaction client/);
    });
  });
});
