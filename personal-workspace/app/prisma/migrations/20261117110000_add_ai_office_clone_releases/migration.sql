-- CreateTable: ai_office_clone_releases
CREATE TABLE IF NOT EXISTS "ai_office_clone_releases" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "sha" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "idempotency_key" TEXT NOT NULL,
    "config_digest" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_office_clone_releases_pkey" PRIMARY KEY ("id")
);

-- CreateTable: ai_office_clone_deployments
CREATE TABLE IF NOT EXISTS "ai_office_clone_deployments" (
    "id" TEXT NOT NULL,
    "release_id" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'deploy',
    "result" TEXT NOT NULL DEFAULT 'running',
    "report_path" TEXT,
    "rollback_ref" TEXT,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(6),

    CONSTRAINT "ai_office_clone_deployments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ai_office_clone_releases_idempotency_key_key"
ON "ai_office_clone_releases" ("idempotency_key");

CREATE INDEX IF NOT EXISTS "ai_office_clone_releases_task_id_idx"
ON "ai_office_clone_releases" ("task_id");

CREATE INDEX IF NOT EXISTS "ai_office_clone_releases_state_idx"
ON "ai_office_clone_releases" ("state");

CREATE UNIQUE INDEX IF NOT EXISTS "ai_office_clone_deployments_release_id_attempt_key"
ON "ai_office_clone_deployments" ("release_id", "attempt");

CREATE INDEX IF NOT EXISTS "ai_office_clone_deployments_result_started_at_idx"
ON "ai_office_clone_deployments" ("result", "started_at");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ai_office_clone_releases_task_id_fkey'
    ) THEN
        ALTER TABLE "ai_office_clone_releases"
        ADD CONSTRAINT "ai_office_clone_releases_task_id_fkey"
        FOREIGN KEY ("task_id") REFERENCES "ai_office_clone_tasks"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ai_office_clone_deployments_release_id_fkey'
    ) THEN
        ALTER TABLE "ai_office_clone_deployments"
        ADD CONSTRAINT "ai_office_clone_deployments_release_id_fkey"
        FOREIGN KEY ("release_id") REFERENCES "ai_office_clone_releases"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
