-- CreateTable
CREATE TABLE "studio_video_snapshots" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "video_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot_hash" TEXT NOT NULL,
    "aspect" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "fps" INTEGER NOT NULL DEFAULT 30,
    "total_frames" INTEGER NOT NULL,
    "total_duration_ms" INTEGER NOT NULL,
    "manifest" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "studio_video_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "studio_demo_renders" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "video_id" TEXT NOT NULL,
    "snapshot_id" TEXT NOT NULL,
    "job_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "file_path" TEXT,
    "size_bytes" INTEGER,
    "duration_seconds" DOUBLE PRECISION,
    "error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),

    CONSTRAINT "studio_demo_renders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "studio_video_snapshots_user_id_idx" ON "studio_video_snapshots"("user_id");

-- CreateIndex
CREATE INDEX "studio_video_snapshots_video_id_snapshot_hash_idx" ON "studio_video_snapshots"("video_id", "snapshot_hash");

-- CreateIndex
CREATE UNIQUE INDEX "studio_video_snapshots_video_id_version_key" ON "studio_video_snapshots"("video_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "studio_demo_renders_job_id_key" ON "studio_demo_renders"("job_id");

-- CreateIndex
CREATE INDEX "studio_demo_renders_user_id_idx" ON "studio_demo_renders"("user_id");

-- CreateIndex
CREATE INDEX "studio_demo_renders_video_id_created_at_idx" ON "studio_demo_renders"("video_id", "created_at");

-- CreateIndex
CREATE INDEX "studio_demo_renders_snapshot_id_idx" ON "studio_demo_renders"("snapshot_id");

-- AddForeignKey
ALTER TABLE "studio_video_snapshots" ADD CONSTRAINT "studio_video_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_video_snapshots" ADD CONSTRAINT "studio_video_snapshots_video_id_fkey" FOREIGN KEY ("video_id") REFERENCES "studio_videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_demo_renders" ADD CONSTRAINT "studio_demo_renders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_demo_renders" ADD CONSTRAINT "studio_demo_renders_video_id_fkey" FOREIGN KEY ("video_id") REFERENCES "studio_videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_demo_renders" ADD CONSTRAINT "studio_demo_renders_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "studio_video_snapshots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_demo_renders" ADD CONSTRAINT "studio_demo_renders_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "studio_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
