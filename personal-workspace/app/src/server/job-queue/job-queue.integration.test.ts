import { describe, it, expect, beforeAll, afterEach, afterAll } from "vitest";
import { PgBoss } from "pg-boss";
import {
  STUDIO_AI_QUEUE,
  STUDIO_MUSE_SESSION_QUEUE,
  STUDIO_MUSE_CLIPS_QUEUE,
  STUDIO_RENDER_QUEUE,
  type StudioAiJobPayload,
  type StudioMuseSessionJobPayload,
  type StudioMuseClipsJobPayload,
} from "./types";
import { registerStudioQueues, getWorkOptionsForQueue } from "./registry";
import { enqueueJob, enqueueJobInTx } from "./producer";
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";

export function extractDatabaseName(urlString?: string): string | null {
  if (!urlString) return null;
  try {
    const u = new URL(urlString);
    const dbName = u.pathname.replace(/^\//, "").split("?")[0];
    return dbName || null;
  } catch {
    return null;
  }
}

const testDbUrl = process.env.DATABASE_URL_TEST;
const hasValidTestDb =
  !!testDbUrl && extractDatabaseName(testDbUrl) === "personal_workspace_test";

describe.runIf(hasValidTestDb)(
  "Job Queue Integration on personal_workspace_test",
  () => {
    let bossA: PgBoss;
    let bossB: PgBoss;
    let pool: Pool;
    let prisma: PrismaClient;
    const testSchema = `pgboss_test_${randomUUID().replaceAll("-", "")}`;

    beforeAll(async () => {
      const dbName = extractDatabaseName(testDbUrl);
      if (dbName !== "personal_workspace_test") {
        throw new Error(
          `Integration tests must strictly use database 'personal_workspace_test', received: '${dbName}'`
        );
      }

      // Worker process A
      bossA = new PgBoss({
        connectionString: testDbUrl,
        schema: testSchema,
        max: 2,
      });
      await bossA.start();
      await registerStudioQueues(bossA);

      // Worker process B (simulating second independent worker process)
      bossB = new PgBoss({
        connectionString: testDbUrl,
        schema: testSchema,
        max: 2,
      });
      await bossB.start();
      await registerStudioQueues(bossB);

      pool = new Pool({ connectionString: testDbUrl });
      const adapter = new PrismaPg({ connectionString: testDbUrl, max: 2 });
      prisma = new PrismaClient({ adapter });
    });

    const createdJobIds: string[] = [];

    afterEach(async () => {
      if (createdJobIds.length > 0) {
        await pool
          .query(`DELETE FROM "${testSchema}".job WHERE id = ANY($1::uuid[])`, [
            createdJobIds,
          ])
          .catch(() => {});
        createdJobIds.length = 0;
      }
    });

    afterAll(async () => {
      if (prisma) await prisma.$disconnect();
      if (bossA) await bossA.stop();
      if (bossB) await bossB.stop();
      if (pool) {
        if (!/^pgboss_test_[a-f0-9]{32}$/.test(testSchema)) throw new Error("Invalid test schema");
        await pool.query(`DROP SCHEMA IF EXISTS "${testSchema}" CASCADE`);
        await pool.end();
      }
    });

    it("registers queues and verifies queue definitions in pgboss.queue", async () => {
      const queues = [
        STUDIO_MUSE_SESSION_QUEUE,
        STUDIO_MUSE_CLIPS_QUEUE,
        STUDIO_RENDER_QUEUE,
        STUDIO_AI_QUEUE,
      ];

      for (const q of queues) {
        const queueObj = await bossA.getQueue(q);
        expect(queueObj).toBeDefined();
        expect(queueObj?.name).toBe(q);
      }
    });

    it("enqueues and fetches a job with canonical global group", async () => {
      const payload: StudioAiJobPayload = {
        payloadVersion: 1,
        jobId: `int-test-ai-${Date.now()}`,
        videoId: "vid-integration-1",
        task: "generate",
        generationToken: `token-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };

      const jobId = await enqueueJob(bossA, STUDIO_AI_QUEUE, payload);
      expect(jobId).toBeDefined();
      createdJobIds.push(jobId);

      const workOpts = getWorkOptionsForQueue(STUDIO_AI_QUEUE);
      const jobs = await bossA.fetch(STUDIO_AI_QUEUE, {
        batchSize: 10,
        groupConcurrency: workOpts.groupConcurrency,
      });

      const matched = jobs?.find((j) => j.id === jobId);
      expect(matched).toBeDefined();
      expect(matched?.data).toEqual(payload);

      if (jobs) {
        for (const j of jobs) {
          await bossA.complete(STUDIO_AI_QUEUE, j.id).catch(() => {});
        }
      }
    });

    it("enqueues in same Prisma transaction: committed tx persists job", async () => {
      const payload: StudioAiJobPayload = {
        payloadVersion: 1,
        jobId: `int-tx-commit-${Date.now()}`,
        videoId: "vid-integration-tx-commit",
        task: "check",
        generationToken: `token-commit-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };

      let committedJobId: string | null = null;
      await prisma.$transaction(async (tx) => {
        committedJobId = await enqueueJobInTx(
          tx,
          bossA,
          STUDIO_AI_QUEUE,
          payload
        );
        expect(committedJobId).toBeDefined();
      });

      expect(committedJobId).not.toBeNull();
      createdJobIds.push(committedJobId!);

      const jobs = await bossA.fetch(STUDIO_AI_QUEUE, {
        batchSize: 10,
        groupConcurrency: 3,
      });
      const found = jobs?.some((j) => j.id === committedJobId);
      expect(found).toBe(true);

      if (jobs) {
        for (const j of jobs) {
          await bossA.complete(STUDIO_AI_QUEUE, j.id).catch(() => {});
        }
      }
    });

    it("enqueues in same Prisma transaction: rolled back tx does NOT create job", async () => {
      const payload: StudioAiJobPayload = {
        payloadVersion: 1,
        jobId: `int-tx-rollback-${Date.now()}`,
        videoId: "vid-integration-tx-rollback",
        task: "generate",
        generationToken: `token-rollback-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };

      let rollbackJobId: string | null = null;
      try {
        await prisma.$transaction(async (tx) => {
          rollbackJobId = await enqueueJobInTx(
            tx,
            bossA,
            STUDIO_AI_QUEUE,
            payload
          );
          throw new Error("Deliberate abort to test rollback");
        });
      } catch (err: unknown) {
        expect((err as Error).message).toBe("Deliberate abort to test rollback");
      }

      expect(rollbackJobId).not.toBeNull();

      const jobs = await bossA.fetch(STUDIO_AI_QUEUE, {
        groupConcurrency: 3,
      });
      const found = jobs?.some((j) => j.id === rollbackJobId);
      expect(found).toBe(false);
    });

    it("enforces multi-client global concurrency limit (limit = 1) across independent worker processes", async () => {
      // Clean up any lingering jobs from previous runs
      let lingering = await bossA.fetch(STUDIO_MUSE_SESSION_QUEUE, { batchSize: 10 });
      while (lingering && lingering.length > 0) {
        for (const j of lingering) await bossA.complete(STUDIO_MUSE_SESSION_QUEUE, j.id);
        lingering = await bossA.fetch(STUDIO_MUSE_SESSION_QUEUE, { batchSize: 10 });
      }

      // Enqueue Job 1 (account Alpha) and Job 2 (account Beta)
      // Callers pass custom group options attempting to isolate by account
      const payload1: StudioMuseSessionJobPayload = {
        payloadVersion: 1,
        jobId: `session-acc-alpha-${Date.now()}`,
        accountId: "muse-acc-alpha",
        action: "login",
        generationToken: `token-alpha-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };

      const payload2: StudioMuseSessionJobPayload = {
        payloadVersion: 1,
        jobId: `session-acc-beta-${Date.now()}`,
        accountId: "muse-acc-beta",
        action: "login",
        generationToken: `token-beta-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };

      const job1Id = await enqueueJob(
        bossA,
        STUDIO_MUSE_SESSION_QUEUE,
        payload1,
        { group: { id: "muse-account-alpha" } }
      );
      const job2Id = await enqueueJob(
        bossA,
        STUDIO_MUSE_SESSION_QUEUE,
        payload2,
        { group: { id: "muse-account-beta" } }
      );

      expect(job1Id).toBeDefined();
      expect(job2Id).toBeDefined();

      const workOpts = getWorkOptionsForQueue(STUDIO_MUSE_SESSION_QUEUE);
      expect(workOpts.groupConcurrency).toBe(1);

      // Worker A fetches first: gets exactly 1 job (limit 1)
      const jobsA = await bossA.fetch(STUDIO_MUSE_SESSION_QUEUE, {
        groupConcurrency: workOpts.groupConcurrency,
      });
      expect(jobsA).toHaveLength(1);
      const activeJob = jobsA![0];

      // While Worker A holds activeJob, Worker B attempts to fetch
      // Because producer pinned the canonical queue group, the active count for the queue is 1.
      // Worker B MUST receive 0 jobs, proving custom groups cannot bypass global limit 1 across multiple workers!
      const jobsB = await bossB.fetch(STUDIO_MUSE_SESSION_QUEUE, {
        groupConcurrency: workOpts.groupConcurrency,
      });
      expect(jobsB ?? []).toHaveLength(0);

      // Now Worker A completes its job
      await bossA.complete(STUDIO_MUSE_SESSION_QUEUE, activeJob.id);

      // Now Worker B fetches again: the slot is freed, so Worker B gets the second job
      const jobsBAfter = await bossB.fetch(STUDIO_MUSE_SESSION_QUEUE, {
        groupConcurrency: workOpts.groupConcurrency,
      });
      expect(jobsBAfter).toHaveLength(1);

      // Complete second job
      await bossB.complete(STUDIO_MUSE_SESSION_QUEUE, jobsBAfter![0].id);
    });

    it("enforces multi-client global concurrency limit (limit = 3) on clips queue across independent workers", async () => {
      // Clean up any lingering jobs
      let lingering = await bossA.fetch(STUDIO_MUSE_CLIPS_QUEUE, { batchSize: 10 });
      while (lingering && lingering.length > 0) {
        for (const j of lingering) await bossA.complete(STUDIO_MUSE_CLIPS_QUEUE, j.id);
        lingering = await bossA.fetch(STUDIO_MUSE_CLIPS_QUEUE, { batchSize: 10 });
      }

      // Enqueue 5 clip jobs across different accounts
      const clipJobIds: string[] = [];
      for (let i = 0; i < 5; i++) {
        const payload: StudioMuseClipsJobPayload = {
          payloadVersion: 1,
          jobId: `clip-job-${i}-${Date.now()}`,
          accountId: `muse-acc-${i}`,
          videoId: `video-${i}`,
          sceneIndices: [i],
          generationToken: `token-clip-${i}-${Date.now()}`,
          createdAt: new Date().toISOString(),
        };
        const id = await enqueueJob(bossA, STUDIO_MUSE_CLIPS_QUEUE, payload, {
          group: { id: `account-custom-${i}` },
        });
        clipJobIds.push(id);
      }
      expect(clipJobIds).toHaveLength(5);

      const workOpts = getWorkOptionsForQueue(STUDIO_MUSE_CLIPS_QUEUE);
      expect(workOpts.groupConcurrency).toBe(3);

      // Worker A fetches with batchSize 2
      const jobsA = await bossA.fetch(STUDIO_MUSE_CLIPS_QUEUE, {
        batchSize: 2,
        groupConcurrency: workOpts.groupConcurrency,
      });
      expect(jobsA).toHaveLength(2);

      // Worker B attempts to fetch with batchSize 2: only 1 slot left until limit 3 is reached
      const jobsB = await bossB.fetch(STUDIO_MUSE_CLIPS_QUEUE, {
        batchSize: 2,
        groupConcurrency: workOpts.groupConcurrency,
      });
      expect(jobsB).toHaveLength(1);

      // Total currently active jobs across Worker A and Worker B is 2 + 1 = 3
      // A third fetch by either worker must receive 0 jobs
      const jobsThird = await bossA.fetch(STUDIO_MUSE_CLIPS_QUEUE, {
        batchSize: 2,
        groupConcurrency: workOpts.groupConcurrency,
      });
      expect(jobsThird ?? []).toHaveLength(0);

      // Clean up active jobs
      for (const j of jobsA!) await bossA.complete(STUDIO_MUSE_CLIPS_QUEUE, j.id);
      for (const j of jobsB!) await bossB.complete(STUDIO_MUSE_CLIPS_QUEUE, j.id);

      // Now fetch remaining 2 jobs
      const remainingJobs = await bossB.fetch(STUDIO_MUSE_CLIPS_QUEUE, {
        batchSize: 5,
        groupConcurrency: workOpts.groupConcurrency,
      });
      expect(remainingJobs).toHaveLength(2);
      for (const j of remainingJobs!) await bossB.complete(STUDIO_MUSE_CLIPS_QUEUE, j.id);
    });
  }
);
