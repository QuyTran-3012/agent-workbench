-- AlterTable
ALTER TABLE "studio_videos" ADD COLUMN     "muse_no_voice" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "muse_subtitles" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "muse_voice_merge" BOOLEAN NOT NULL DEFAULT false;
