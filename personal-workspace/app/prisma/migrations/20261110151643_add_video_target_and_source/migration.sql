-- AlterTable
ALTER TABLE "studio_videos" ADD COLUMN     "source_kind" TEXT NOT NULL DEFAULT 'idea',
ADD COLUMN     "target_seconds" INTEGER;
