-- AlterTable
ALTER TABLE "studio_scenes" ADD COLUMN     "duration" INTEGER NOT NULL DEFAULT 10;

-- AlterTable
ALTER TABLE "studio_videos" ADD COLUMN     "character_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "setting_ids" TEXT[] DEFAULT ARRAY[]::TEXT[];
