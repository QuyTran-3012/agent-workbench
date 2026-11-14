-- AlterTable
ALTER TABLE "studio_jobs" ADD COLUMN "execution_token" TEXT;
ALTER TABLE "studio_jobs" ADD COLUMN "boss_job_id" TEXT;

-- AlterTable
ALTER TABLE "studio_videos" ADD COLUMN "execution_token" TEXT;

-- CreateIndex
CREATE INDEX "studio_jobs_execution_token_idx" ON "studio_jobs"("execution_token");

-- CreateIndex
CREATE INDEX "studio_jobs_boss_job_id_idx" ON "studio_jobs"("boss_job_id");

-- CreateIndex
CREATE INDEX "studio_videos_execution_token_idx" ON "studio_videos"("execution_token");
