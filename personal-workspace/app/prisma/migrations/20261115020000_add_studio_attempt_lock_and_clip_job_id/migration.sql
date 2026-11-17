-- AlterTable
ALTER TABLE "studio_muse_accounts" ADD COLUMN "locked_by_attempt_token" TEXT;

-- AlterTable
ALTER TABLE "studio_clips" ADD COLUMN "job_id" TEXT;

-- CreateIndex
CREATE INDEX "studio_muse_accounts_locked_by_attempt_token_idx" ON "studio_muse_accounts"("locked_by_attempt_token");

-- CreateIndex
CREATE INDEX "studio_clips_job_id_idx" ON "studio_clips"("job_id");

-- AddForeignKey
ALTER TABLE "studio_clips" ADD CONSTRAINT "studio_clips_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "studio_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
