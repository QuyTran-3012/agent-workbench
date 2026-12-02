-- AlterTable
ALTER TABLE "studio_videos" ADD COLUMN "transition" TEXT NOT NULL DEFAULT 'fade';

-- AlterTable
ALTER TABLE "studio_scenes" ADD COLUMN "transition" TEXT;
