import "server-only";
import {
  PgBoss,
  fromPrisma,
  type SendOptions,
  type Db,
  type GroupOptions,
} from "pg-boss";
import type {
  BaseJobPayload,
  StudioQueueName,
  StudioJobPayloadMap,
  PrismaTransactionLike,
} from "./types";
import { isStudioQueue, getCanonicalGroupId } from "./registry";

export function validatePayload<T extends BaseJobPayload>(payload: T): void {
  if (!payload) {
    throw new Error("Job payload cannot be null or undefined");
  }
  if (typeof payload.payloadVersion !== "number" || payload.payloadVersion < 1) {
    throw new Error(
      `Invalid payloadVersion: ${payload.payloadVersion}. Must be a positive integer.`
    );
  }
  if (!payload.jobId || typeof payload.jobId !== "string" || payload.jobId.trim().length === 0) {
    throw new Error("Job payload requires a non-empty string jobId");
  }
  if (!payload.createdAt || typeof payload.createdAt !== "string") {
    throw new Error("Job payload requires an ISO string createdAt");
  }
}

function resolveGroupOptions(
  queueName: StudioQueueName,
  customGroup?: GroupOptions
): GroupOptions {
  // Global concurrency limits (1/3/2/3) across all worker processes require
  // all jobs on the queue to share the fixed canonical queue group ID.
  // Custom group IDs must NOT override the queue group, as multiple distinct
  // group IDs (e.g. per-account) would fragment the count in pg-boss and allow
  // active jobs to exceed the total limit.
  const id = getCanonicalGroupId(queueName);
  const group: GroupOptions = { id };
  if (customGroup?.tier && typeof customGroup.tier === "string" && customGroup.tier.trim().length > 0) {
    group.tier = customGroup.tier.trim();
  }
  return group;
}

export async function enqueueJob<K extends StudioQueueName>(
  boss: PgBoss,
  queueName: K,
  payload: StudioJobPayloadMap[K],
  options?: SendOptions
): Promise<string> {
  if (!isStudioQueue(queueName)) {
    throw new Error(`Invalid Studio queue name: ${queueName}`);
  }
  validatePayload(payload);

  const group = resolveGroupOptions(queueName, options?.group);
  const sendOptions: SendOptions = {
    ...options,
    group,
  };

  const jobId = await boss.send(queueName, payload, sendOptions);
  if (!jobId) {
    throw new Error(`Failed to enqueue job to ${queueName}: pg-boss returned null`);
  }
  return jobId;
}

export async function enqueueJobInTx<K extends StudioQueueName>(
  tx: PrismaTransactionLike,
  boss: PgBoss,
  queueName: K,
  payload: StudioJobPayloadMap[K],
  options?: Omit<SendOptions, "db">
): Promise<string> {
  if (!tx || typeof tx.$queryRawUnsafe !== "function") {
    throw new Error(
      "enqueueJobInTx requires a valid Prisma transaction client implementing $queryRawUnsafe"
    );
  }
  const dbAdapter = fromPrisma(tx);
  return enqueueWithDb(dbAdapter, boss, queueName, payload, options);
}

export async function enqueueWithDb<K extends StudioQueueName>(
  db: Db,
  boss: PgBoss,
  queueName: K,
  payload: StudioJobPayloadMap[K],
  options?: Omit<SendOptions, "db">
): Promise<string> {
  if (!isStudioQueue(queueName)) {
    throw new Error(`Invalid Studio queue name: ${queueName}`);
  }
  validatePayload(payload);

  const group = resolveGroupOptions(queueName, options?.group);
  const sendOptions: SendOptions = {
    ...options,
    db,
    group,
  };

  const jobId = await boss.send(queueName, payload, sendOptions);
  if (!jobId) {
    throw new Error(`Failed to enqueue transactional job to ${queueName}: pg-boss returned null`);
  }
  return jobId;
}
