import "server-only";
import type { SendOptions, WorkOptions, Db } from "pg-boss";

export const STUDIO_MUSE_SESSION_QUEUE = "studio-muse-session" as const;
export const STUDIO_MUSE_CLIPS_QUEUE = "studio-muse-clips" as const;
export const STUDIO_RENDER_QUEUE = "studio-render" as const;
export const STUDIO_AI_QUEUE = "studio-ai" as const;
export const STUDIO_TTS_QUEUE = "studio-tts" as const;

export const STUDIO_QUEUES = [
  STUDIO_MUSE_SESSION_QUEUE,
  STUDIO_MUSE_CLIPS_QUEUE,
  STUDIO_RENDER_QUEUE,
  STUDIO_AI_QUEUE,
  STUDIO_TTS_QUEUE,
] as const;

export type StudioQueueName = (typeof STUDIO_QUEUES)[number];

export const QUEUE_CONCURRENCY_LIMITS: Record<StudioQueueName, number> = {
  [STUDIO_MUSE_SESSION_QUEUE]: 1,
  [STUDIO_MUSE_CLIPS_QUEUE]: 3,
  [STUDIO_RENDER_QUEUE]: 2,
  [STUDIO_AI_QUEUE]: 3,
  [STUDIO_TTS_QUEUE]: 1,
};

export const TOTAL_STUDIO_GLOBAL_CONCURRENCY = Object.values(
  QUEUE_CONCURRENCY_LIMITS
).reduce((sum, limit) => sum + limit, 0);

export interface QueueDefinition {
  name: StudioQueueName;
  globalConcurrency: number;
  retryLimit: number;
  retryDelay: number;
  retryBackoff: boolean;
  expireInSeconds: number;
}

export interface BaseJobPayload {
  payloadVersion: number;
  jobId: string;
  createdAt: string;
}

export interface StudioAiJobPayload extends BaseJobPayload {
  payloadVersion: 1;
  videoId?: string;
  userId?: string;
  task: "generate" | "check" | "philo_generate";
  generationToken: string;
  options?: Record<string, unknown>;
}

export interface StudioMuseSessionJobPayload extends BaseJobPayload {
  payloadVersion: 1;
  accountId: string;
  action: "login" | "check";
  generationToken: string;
  options?: Record<string, unknown>;
}

export interface StudioMuseClipsJobPayload extends BaseJobPayload {
  payloadVersion: 1;
  accountId?: string;
  videoId: string;
  sceneIndices?: number[];
  sceneIds?: string[];
  generationToken: string;
  options?: Record<string, unknown>;
}

export interface StudioRenderJobPayload extends BaseJobPayload {
  payloadVersion: 1;
  videoId: string;
  compositionId: string;
  generationToken: string;
  outputPath?: string;
  demoRenderId?: string;
  snapshotId?: string;
}

export interface StudioTtsJobPayload extends BaseJobPayload {
  payloadVersion: 1;
  videoId: string;
  sceneIds: string[];
  generationToken: string;
}

export type StudioJobPayloadMap = {
  [STUDIO_AI_QUEUE]: StudioAiJobPayload;
  [STUDIO_MUSE_SESSION_QUEUE]: StudioMuseSessionJobPayload;
  [STUDIO_MUSE_CLIPS_QUEUE]: StudioMuseClipsJobPayload;
  [STUDIO_RENDER_QUEUE]: StudioRenderJobPayload;
  [STUDIO_TTS_QUEUE]: StudioTtsJobPayload;
};

export type JobQueueLifecycleStatus =
  | "uninitialized"
  | "starting"
  | "running"
  | "stopping"
  | "stopped";

export interface JobQueueConfig {
  connectionString?: string;
  schema?: string;
  max?: number;
  supervise?: boolean;
}

// -------------------------------------------------------------
// AI Office Clone Queue Types
// -------------------------------------------------------------

export const AI_OFFICE_CLONE_QUEUE = "ai-office-clone" as const;
export const AI_OFFICE_CLONE_MAINTENANCE_QUEUE = "ai-office-clone-maintenance" as const;
export type AiOfficeCloneQueueName =
  | typeof AI_OFFICE_CLONE_QUEUE
  | typeof AI_OFFICE_CLONE_MAINTENANCE_QUEUE;

export interface AiOfficeCloneJobPayload extends BaseJobPayload {
  payloadVersion: 1;
  projectId: string;
  taskId: string;
  taskRunId: string;
  attempt: number;
  idempotencyKey: string;
  stage?: string;
}

export interface AiOfficeCloneQueueDefinition {
  name: AiOfficeCloneQueueName;
  globalConcurrency: number;
  retryLimit: number;
  retryDelay: number;
  retryBackoff: boolean;
  expireInSeconds: number;
}

export interface PrismaTransactionLike {
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
}

export type { SendOptions, WorkOptions, Db };
