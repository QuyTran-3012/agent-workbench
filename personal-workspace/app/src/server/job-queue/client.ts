import "server-only";
import { PgBoss, type ConstructorOptions, type StopOptions } from "pg-boss";
import type { JobQueueConfig, JobQueueLifecycleStatus } from "./types";
import { registerStudioQueues } from "./registry";

export const DEFAULT_SCHEMA = "pgboss";
export const DEFAULT_MAX_CONNECTIONS = 5;

export interface BossManager {
  getStatus(): JobQueueLifecycleStatus;
  getClient(): PgBoss;
  start(): Promise<PgBoss>;
  stop(options?: StopOptions): Promise<void>;
}

export function createBossClient(config?: JobQueueConfig): PgBoss {
  const connectionString =
    config?.connectionString ?? process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "Database connection string is required to initialize PgBoss"
    );
  }

  const options: ConstructorOptions = {
    connectionString,
    schema: config?.schema ?? DEFAULT_SCHEMA,
    max: config?.max ?? DEFAULT_MAX_CONNECTIONS,
    supervise: config?.supervise ?? true,
    migrate: true,
  };

  const boss = new PgBoss(options);
  // Without a listener, EventEmitter throws on "error": one dropped DB connection would crash the whole worker.
  boss.on("error", (error) => {
    console.error("[job-queue] pg-boss error:", error instanceof Error ? error.message : error);
  });
  return boss;
}

export class JobQueueLifecycleManager implements BossManager {
  private boss: PgBoss | null = null;
  private status: JobQueueLifecycleStatus = "uninitialized";
  private config?: JobQueueConfig;
  private startingPromise: Promise<PgBoss> | null = null;
  private stoppingPromise: Promise<void> | null = null;

  constructor(config?: JobQueueConfig) {
    this.config = config;
  }

  getStatus(): JobQueueLifecycleStatus {
    return this.status;
  }

  getClient(): PgBoss {
    if (!this.boss) {
      this.boss = createBossClient(this.config);
    }
    return this.boss;
  }

  async start(): Promise<PgBoss> {
    if (this.status === "running" && this.boss) {
      return this.boss;
    }
    if (this.startingPromise) {
      return this.startingPromise;
    }

    this.startingPromise = (async () => {
      this.status = "starting";
      try {
        const client = this.getClient();
        await client.start();
        await registerStudioQueues(client);
        this.status = "running";
        return client;
      } catch (error) {
        this.status = "stopped";
        // start() may have opened the pool before queue registration failed.
        // Preserve the startup error while releasing that partially started client.
        if (this.boss) {
          await this.boss.stop().catch(() => {});
        }
        this.boss = null;
        throw error;
      } finally {
        this.startingPromise = null;
      }
    })();

    return this.startingPromise;
  }

  async stop(options?: StopOptions): Promise<void> {
    if (this.status === "stopped" || this.status === "uninitialized") {
      return;
    }
    if (this.stoppingPromise) {
      return this.stoppingPromise;
    }

    this.stoppingPromise = (async () => {
      this.status = "stopping";
      try {
        if (this.boss) {
          await this.boss.stop(options);
        }
      } finally {
        this.status = "stopped";
        this.boss = null;
        this.stoppingPromise = null;
      }
    })();

    return this.stoppingPromise;
  }
}

let defaultManager: JobQueueLifecycleManager | null = null;

export function getBossManager(config?: JobQueueConfig): BossManager {
  if (!defaultManager) {
    defaultManager = new JobQueueLifecycleManager(config);
  }
  return defaultManager;
}

export function createIsolatedBossManager(config?: JobQueueConfig): BossManager {
  return new JobQueueLifecycleManager(config);
}

export async function startJobQueue(config?: JobQueueConfig): Promise<PgBoss> {
  const manager = getBossManager(config);
  return manager.start();
}

export async function stopJobQueue(options?: StopOptions): Promise<void> {
  if (defaultManager) {
    await defaultManager.stop(options);
    defaultManager = null;
  }
}
