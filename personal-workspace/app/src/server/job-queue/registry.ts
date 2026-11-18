import "server-only";
import { PgBoss, type WorkOptions } from "pg-boss";
import {
  STUDIO_QUEUES,
  type StudioQueueName,
  type QueueDefinition,
  STUDIO_MUSE_SESSION_QUEUE,
  STUDIO_MUSE_CLIPS_QUEUE,
  STUDIO_RENDER_QUEUE,
  STUDIO_AI_QUEUE,
  STUDIO_TTS_QUEUE,
  AI_OFFICE_CLONE_QUEUE,
  AI_OFFICE_CLONE_MAINTENANCE_QUEUE,
  type AiOfficeCloneQueueName,
  type AiOfficeCloneQueueDefinition,
} from "./types";

export const QUEUE_DEFINITIONS: Record<StudioQueueName, QueueDefinition> = {
  [STUDIO_MUSE_SESSION_QUEUE]: {
    name: STUDIO_MUSE_SESSION_QUEUE,
    globalConcurrency: 1,
    retryLimit: 2,
    retryDelay: 10,
    retryBackoff: true,
    expireInSeconds: 300,
  },
  [STUDIO_MUSE_CLIPS_QUEUE]: {
    name: STUDIO_MUSE_CLIPS_QUEUE,
    globalConcurrency: 3,
    retryLimit: 2,
    retryDelay: 15,
    retryBackoff: true,
    expireInSeconds: 900,
  },
  [STUDIO_RENDER_QUEUE]: {
    name: STUDIO_RENDER_QUEUE,
    globalConcurrency: 2,
    retryLimit: 1,
    retryDelay: 30,
    retryBackoff: false,
    expireInSeconds: 1800,
  },
  [STUDIO_AI_QUEUE]: {
    name: STUDIO_AI_QUEUE,
    globalConcurrency: 3,
    retryLimit: 3,
    retryDelay: 5,
    retryBackoff: true,
    expireInSeconds: 300,
  },
  [STUDIO_TTS_QUEUE]: {
    name: STUDIO_TTS_QUEUE,
    globalConcurrency: 1,
    retryLimit: 1,
    retryDelay: 15,
    retryBackoff: false,
    expireInSeconds: 1800,
  },
};

export function isStudioQueue(name: string): name is StudioQueueName {
  return (STUDIO_QUEUES as readonly string[]).includes(name);
}

export function getQueueDefinition(name: StudioQueueName): QueueDefinition {
  const def = QUEUE_DEFINITIONS[name];
  if (!def) {
    throw new Error(`Unknown studio queue: ${name}`);
  }
  return def;
}

/**
 * Returns the fixed canonical group ID for a queue.
 * Global queue limits (1/3/2/3) across distributed workers require every job
 * on the queue to share this fixed group ID, ensuring that pg-boss's groupConcurrency
 * enforces the total limit across all workers and accounts.
 */
export function getCanonicalGroupId(queueName: StudioQueueName): string {
  return queueName;
}

export function getWorkOptionsForQueue(queueName: StudioQueueName): WorkOptions {
  const def = getQueueDefinition(queueName);
  return {
    groupConcurrency: def.globalConcurrency,
    localConcurrency: def.globalConcurrency,
  };
}

export async function registerStudioQueues(boss: PgBoss): Promise<void> {
  for (const queueName of STUDIO_QUEUES) {
    const def = QUEUE_DEFINITIONS[queueName];
    await boss.createQueue(queueName, {
      retryLimit: def.retryLimit,
      retryDelay: def.retryDelay,
      retryBackoff: def.retryBackoff,
      expireInSeconds: def.expireInSeconds,
    });
  }
}

// -------------------------------------------------------------
// AI Office Clone Queue Registry
// -------------------------------------------------------------

export const AI_OFFICE_CLONE_QUEUE_DEFINITION: AiOfficeCloneQueueDefinition = {
  name: AI_OFFICE_CLONE_QUEUE,
  globalConcurrency: 5,
  retryLimit: 3,
  retryDelay: 10,
  retryBackoff: true,
  expireInSeconds: 900,
};

export const AI_OFFICE_CLONE_MAINTENANCE_QUEUE_DEFINITION: AiOfficeCloneQueueDefinition = {
  name: AI_OFFICE_CLONE_MAINTENANCE_QUEUE,
  globalConcurrency: 1,
  retryLimit: 1,
  retryDelay: 30,
  retryBackoff: false,
  expireInSeconds: 1800,
};

export function isAiOfficeCloneQueue(
  name: string
): name is AiOfficeCloneQueueName {
  return (
    name === AI_OFFICE_CLONE_QUEUE || name === AI_OFFICE_CLONE_MAINTENANCE_QUEUE
  );
}

export function getAiOfficeCloneQueueDefinition(
  name: AiOfficeCloneQueueName = AI_OFFICE_CLONE_QUEUE
): AiOfficeCloneQueueDefinition {
  if (name === AI_OFFICE_CLONE_MAINTENANCE_QUEUE) {
    return AI_OFFICE_CLONE_MAINTENANCE_QUEUE_DEFINITION;
  }
  return AI_OFFICE_CLONE_QUEUE_DEFINITION;
}

export function getAiOfficeCloneCanonicalGroupId(): string {
  return AI_OFFICE_CLONE_QUEUE;
}

export function getAiOfficeCloneWorkOptions(): WorkOptions {
  return {
    groupConcurrency: AI_OFFICE_CLONE_QUEUE_DEFINITION.globalConcurrency,
    localConcurrency: AI_OFFICE_CLONE_QUEUE_DEFINITION.globalConcurrency,
  };
}

export async function registerAiOfficeCloneQueues(boss: PgBoss): Promise<void> {
  const def = AI_OFFICE_CLONE_QUEUE_DEFINITION;
  await boss.createQueue(def.name, {
    retryLimit: def.retryLimit,
    retryDelay: def.retryDelay,
    retryBackoff: def.retryBackoff,
    expireInSeconds: def.expireInSeconds,
  });

  const mDef = AI_OFFICE_CLONE_MAINTENANCE_QUEUE_DEFINITION;
  await boss.createQueue(mDef.name, {
    retryLimit: mDef.retryLimit,
    retryDelay: mDef.retryDelay,
    retryBackoff: mDef.retryBackoff,
    expireInSeconds: mDef.expireInSeconds,
  });
}
