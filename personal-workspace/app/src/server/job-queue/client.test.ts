import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  createBossClient,
  createIsolatedBossManager,
  DEFAULT_SCHEMA,
  DEFAULT_MAX_CONNECTIONS,
} from "./client";
import type { ConstructorOptions } from "pg-boss";
import type { PrismaTransactionLike } from "./types";

const mockStart = vi.fn().mockResolvedValue(undefined);
const mockStop = vi.fn().mockResolvedValue(undefined);
const mockCreateQueue = vi.fn().mockResolvedValue(undefined);
const mockSend = vi.fn().mockResolvedValue("mock-job-id");
const mockFetch = vi.fn().mockResolvedValue([]);
const mockOn = vi.fn();

vi.mock("pg-boss", () => {
  class MockPgBoss {
    options: ConstructorOptions;
    start = mockStart;
    stop = mockStop;
    createQueue = mockCreateQueue;
    send = mockSend;
    fetch = mockFetch;
    on = mockOn;
    constructor(options: ConstructorOptions) {
      this.options = options;
    }
  }

  return {
    PgBoss: MockPgBoss,
    fromPrisma: vi.fn((tx: PrismaTransactionLike) => ({
      executeSql: async (text: string, values?: unknown[]) => {
        const rows = await tx.$queryRawUnsafe(text, ...(values ?? []));
        return { rows: Array.isArray(rows) ? rows : [] };
      },
    })),
  };
});

describe("Job Queue Client Lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a PgBoss client with schema pgboss and default pool limit", () => {
    const client = createBossClient({
      connectionString: "postgresql://test:test@127.0.0.1:5432/personal_workspace_test",
    });

    expect(client).toBeDefined();
    // An unhandled "error" event would crash the worker on one dropped DB connection.
    expect(mockOn).toHaveBeenCalledWith("error", expect.any(Function));
    expect((client as unknown as { options: ConstructorOptions }).options).toEqual(
      expect.objectContaining({
        connectionString:
          "postgresql://test:test@127.0.0.1:5432/personal_workspace_test",
        schema: DEFAULT_SCHEMA,
        max: DEFAULT_MAX_CONNECTIONS,
        supervise: true,
        migrate: true,
      })
    );
  });

  it("strictly prefers DATABASE_URL over DATABASE_URL_TEST when both env vars exist", () => {
    const prevDev = process.env.DATABASE_URL;
    const prevTest = process.env.DATABASE_URL_TEST;

    process.env.DATABASE_URL = "postgresql://prod_user:pass@127.0.0.1:5432/personal_workspace";
    process.env.DATABASE_URL_TEST = "postgresql://test_user:pass@127.0.0.1:5432/personal_workspace_test";

    try {
      const client = createBossClient();
      expect((client as unknown as { options: ConstructorOptions }).options.connectionString).toBe(
        "postgresql://prod_user:pass@127.0.0.1:5432/personal_workspace"
      );
    } finally {
      if (prevDev) process.env.DATABASE_URL = prevDev;
      else delete process.env.DATABASE_URL;

      if (prevTest) process.env.DATABASE_URL_TEST = prevTest;
      else delete process.env.DATABASE_URL_TEST;
    }
  });

  it("throws if connection string is missing", () => {
    const prevDev = process.env.DATABASE_URL;
    const prevTest = process.env.DATABASE_URL_TEST;
    delete process.env.DATABASE_URL;
    delete process.env.DATABASE_URL_TEST;

    try {
      expect(() => createBossClient({})).toThrow(
        /Database connection string is required/
      );
    } finally {
      if (prevDev) process.env.DATABASE_URL = prevDev;
      if (prevTest) process.env.DATABASE_URL_TEST = prevTest;
    }
  });

  it("manages explicit lifecycle transitions (uninitialized -> starting -> running -> stopping -> stopped)", async () => {
    const manager = createIsolatedBossManager({
      connectionString: "postgresql://test:test@127.0.0.1:5432/personal_workspace_test",
    });

    expect(manager.getStatus()).toBe("uninitialized");

    const startPromise = manager.start();
    expect(["starting", "running"]).toContain(manager.getStatus());

    const client = await startPromise;
    expect(manager.getStatus()).toBe("running");
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(mockCreateQueue).toHaveBeenCalledTimes(5);

    // Repeated start returns same client without re-running start
    const client2 = await manager.start();
    expect(client2).toBe(client);
    expect(mockStart).toHaveBeenCalledTimes(1);

    // Stop transitions
    await manager.stop();
    expect(manager.getStatus()).toBe("stopped");
    expect(mockStop).toHaveBeenCalledTimes(1);

    // Repeated stop is a safe no-op
    await manager.stop();
    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it("sets status to stopped if startup fails", async () => {
    const manager = createIsolatedBossManager({
      connectionString: "postgresql://test:test@127.0.0.1:5432/personal_workspace_test",
    });

    mockStart.mockRejectedValueOnce(new Error("Connection refused"));

    await expect(manager.start()).rejects.toThrow("Connection refused");
    expect(manager.getStatus()).toBe("stopped");
    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it("closes the client if queue registration fails after connection startup", async () => {
    const manager = createIsolatedBossManager({
      connectionString: "postgresql://test:test@127.0.0.1:5432/personal_workspace_test",
    });

    mockCreateQueue.mockRejectedValueOnce(new Error("Queue registration failed"));

    await expect(manager.start()).rejects.toThrow("Queue registration failed");
    expect(manager.getStatus()).toBe("stopped");
    expect(mockStop).toHaveBeenCalledTimes(1);
  });
});
