-- AlterTable
ALTER TABLE "studio_videos" ALTER COLUMN "muse_no_voice" SET DEFAULT true;
ALTER TABLE "studio_videos" ALTER COLUMN "muse_subtitles" SET DEFAULT true;
ALTER TABLE "studio_videos" ALTER COLUMN "muse_voice_merge" SET DEFAULT true;

-- Update existing ai_muse videos
UPDATE "studio_videos"
SET "muse_no_voice" = true,
    "muse_subtitles" = true,
    "muse_voice_merge" = true
WHERE "pipeline" = 'ai_muse';
