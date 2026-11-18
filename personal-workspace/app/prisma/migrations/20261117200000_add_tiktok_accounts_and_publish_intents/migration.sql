CREATE TABLE "studio_tiktok_accounts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "session_state" TEXT NOT NULL DEFAULT 'unknown',
    "checked_at" TIMESTAMPTZ(6),
    "last_error_code" TEXT,
    "locked_by_job_id" TEXT,
    "locked_by_attempt_token" TEXT,
    "locked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "studio_tiktok_accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "studio_tiktok_publishes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "video_id" TEXT NOT NULL,
    "demo_render_id" TEXT NOT NULL,
    "snapshot_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "caption_snapshot" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'playwright',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "idempotency_key" TEXT NOT NULL,
    "job_id" TEXT,
    "error_code" TEXT,
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "studio_tiktok_publishes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "studio_tiktok_accounts_user_id_name_key" ON "studio_tiktok_accounts"("user_id", "name");
CREATE INDEX "studio_tiktok_accounts_user_id_position_idx" ON "studio_tiktok_accounts"("user_id", "position");
CREATE INDEX "studio_tiktok_accounts_locked_by_attempt_token_idx" ON "studio_tiktok_accounts"("locked_by_attempt_token");
CREATE UNIQUE INDEX "studio_tiktok_publishes_idempotency_key_key" ON "studio_tiktok_publishes"("idempotency_key");
CREATE UNIQUE INDEX "studio_tiktok_publishes_job_id_key" ON "studio_tiktok_publishes"("job_id");
CREATE INDEX "studio_tiktok_publishes_user_id_video_id_created_at_idx" ON "studio_tiktok_publishes"("user_id", "video_id", "created_at");
CREATE INDEX "studio_tiktok_publishes_account_id_status_idx" ON "studio_tiktok_publishes"("account_id", "status");
CREATE INDEX "studio_tiktok_publishes_snapshot_id_idx" ON "studio_tiktok_publishes"("snapshot_id");

ALTER TABLE "studio_tiktok_accounts" ADD CONSTRAINT "studio_tiktok_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "studio_tiktok_publishes" ADD CONSTRAINT "studio_tiktok_publishes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "studio_tiktok_publishes" ADD CONSTRAINT "studio_tiktok_publishes_video_id_fkey" FOREIGN KEY ("video_id") REFERENCES "studio_videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "studio_tiktok_publishes" ADD CONSTRAINT "studio_tiktok_publishes_demo_render_id_fkey" FOREIGN KEY ("demo_render_id") REFERENCES "studio_demo_renders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "studio_tiktok_publishes" ADD CONSTRAINT "studio_tiktok_publishes_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "studio_video_snapshots"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "studio_tiktok_publishes" ADD CONSTRAINT "studio_tiktok_publishes_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "studio_tiktok_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "studio_tiktok_publishes" ADD CONSTRAINT "studio_tiktok_publishes_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "studio_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
