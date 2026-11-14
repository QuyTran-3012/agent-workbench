-- CreateTable
CREATE TABLE "crawl_worker_heartbeats" (
    "worker_id" TEXT NOT NULL,
    "hostname" TEXT,
    "pid" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'idle',
    "active_runs_count" INTEGER NOT NULL DEFAULT 0,
    "last_heartbeat_at" TIMESTAMPTZ(6) NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata_json" JSONB,

    CONSTRAINT "crawl_worker_heartbeats_pkey" PRIMARY KEY ("worker_id")
);

-- CreateIndex
CREATE INDEX "crawl_worker_heartbeats_last_heartbeat_at_idx" ON "crawl_worker_heartbeats"("last_heartbeat_at" DESC);
