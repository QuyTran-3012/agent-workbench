-- CreateTable
CREATE TABLE "studio_ai_settings" (
    "user_id" TEXT NOT NULL,
    "base_url" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "api_key_enc" TEXT,
    "api_key_last4" TEXT,
    "default_language" TEXT NOT NULL DEFAULT 'vi',
    "clip_timeout_sec" INTEGER NOT NULL DEFAULT 180,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "studio_ai_settings_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "studio_assets" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "studio_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "studio_library_items" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "image_asset_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "studio_library_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "studio_videos" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "pipeline" TEXT NOT NULL,
    "idea" TEXT NOT NULL,
    "style" TEXT NOT NULL,
    "aspect" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "muse_account_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "script_issues" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "studio_videos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "studio_scenes" (
    "id" TEXT NOT NULL,
    "video_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "character_ids" TEXT[],
    "setting_id" TEXT,
    "dialogue" JSONB NOT NULL,
    "needs_fix" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "studio_scenes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "studio_jobs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "video_id" TEXT,
    "type" TEXT NOT NULL,
    "lane" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "payload" JSONB NOT NULL DEFAULT '{}',
    "result" JSONB,
    "log" JSONB NOT NULL DEFAULT '[]',
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "cancel_requested" BOOLEAN NOT NULL DEFAULT false,
    "heartbeat_at" TIMESTAMPTZ(6),
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "studio_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "studio_assets_user_id_idx" ON "studio_assets"("user_id");

-- CreateIndex
CREATE INDEX "studio_library_items_user_id_idx" ON "studio_library_items"("user_id");

-- CreateIndex
CREATE INDEX "studio_library_items_image_asset_id_idx" ON "studio_library_items"("image_asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "studio_library_items_user_id_kind_slug_key" ON "studio_library_items"("user_id", "kind", "slug");

-- CreateIndex
CREATE INDEX "studio_videos_user_id_idx" ON "studio_videos"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "studio_videos_user_id_index_key" ON "studio_videos"("user_id", "index");

-- CreateIndex
CREATE INDEX "studio_scenes_video_id_position_idx" ON "studio_scenes"("video_id", "position");

-- CreateIndex
CREATE INDEX "studio_jobs_lane_status_created_at_idx" ON "studio_jobs"("lane", "status", "created_at");

-- CreateIndex
CREATE INDEX "studio_jobs_user_id_idx" ON "studio_jobs"("user_id");

-- CreateIndex
CREATE INDEX "studio_jobs_video_id_idx" ON "studio_jobs"("video_id");

-- AddForeignKey
ALTER TABLE "studio_ai_settings" ADD CONSTRAINT "studio_ai_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_assets" ADD CONSTRAINT "studio_assets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_library_items" ADD CONSTRAINT "studio_library_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_library_items" ADD CONSTRAINT "studio_library_items_image_asset_id_fkey" FOREIGN KEY ("image_asset_id") REFERENCES "studio_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_videos" ADD CONSTRAINT "studio_videos_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_scenes" ADD CONSTRAINT "studio_scenes_video_id_fkey" FOREIGN KEY ("video_id") REFERENCES "studio_videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_jobs" ADD CONSTRAINT "studio_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_jobs" ADD CONSTRAINT "studio_jobs_video_id_fkey" FOREIGN KEY ("video_id") REFERENCES "studio_videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
