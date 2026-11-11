-- AlterTable
ALTER TABLE "studio_scenes" ADD COLUMN     "selected_clip_id" TEXT;

-- CreateTable
CREATE TABLE "studio_muse_accounts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "session_state" TEXT NOT NULL DEFAULT 'unknown',
    "checked_at" TIMESTAMPTZ(6),
    "locked_by_job_id" TEXT,
    "locked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "studio_muse_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "studio_clips" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "video_id" TEXT NOT NULL,
    "scene_id" TEXT,
    "version" INTEGER NOT NULL,
    "muse_account_id" TEXT,
    "prompt" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "gen_ms" INTEGER NOT NULL,
    "attempts" INTEGER NOT NULL,
    "orientation_warning" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "studio_clips_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "studio_muse_accounts_user_id_position_idx" ON "studio_muse_accounts"("user_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "studio_muse_accounts_user_id_name_key" ON "studio_muse_accounts"("user_id", "name");

-- CreateIndex
CREATE INDEX "studio_clips_video_id_idx" ON "studio_clips"("video_id");

-- CreateIndex
CREATE UNIQUE INDEX "studio_clips_scene_id_version_key" ON "studio_clips"("scene_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "studio_scenes_selected_clip_id_key" ON "studio_scenes"("selected_clip_id");

-- CreateIndex
CREATE UNIQUE INDEX studio_muse_accounts_user_id_is_default_unique ON studio_muse_accounts (user_id) WHERE is_default;

-- AddForeignKey
ALTER TABLE "studio_videos" ADD CONSTRAINT "studio_videos_muse_account_id_fkey" FOREIGN KEY ("muse_account_id") REFERENCES "studio_muse_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_scenes" ADD CONSTRAINT "studio_scenes_selected_clip_id_fkey" FOREIGN KEY ("selected_clip_id") REFERENCES "studio_clips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_muse_accounts" ADD CONSTRAINT "studio_muse_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_clips" ADD CONSTRAINT "studio_clips_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_clips" ADD CONSTRAINT "studio_clips_video_id_fkey" FOREIGN KEY ("video_id") REFERENCES "studio_videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_clips" ADD CONSTRAINT "studio_clips_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "studio_scenes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_clips" ADD CONSTRAINT "studio_clips_muse_account_id_fkey" FOREIGN KEY ("muse_account_id") REFERENCES "studio_muse_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
