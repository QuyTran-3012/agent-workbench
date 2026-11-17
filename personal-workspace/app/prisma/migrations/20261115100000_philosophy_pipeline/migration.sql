-- AlterTable
ALTER TABLE "studio_videos" ADD COLUMN     "music_asset_id" TEXT,
ADD COLUMN     "philo_meta" JSONB,
ADD COLUMN     "voice_id" TEXT,
ADD COLUMN     "voice_speed" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "studio_scenes" ADD COLUMN     "audio_asset_id" TEXT,
ADD COLUMN     "audio_cues" JSONB,
ADD COLUMN     "audio_duration_ms" INTEGER,
ADD COLUMN     "audio_text_hash" TEXT,
ADD COLUMN     "image_asset_id" TEXT,
ADD COLUMN     "motion" JSONB,
ADD COLUMN     "name" TEXT,
ADD COLUMN     "narration" TEXT,
ADD COLUMN     "quotes" JSONB,
ADD COLUMN     "tail_frames" INTEGER,
ADD COLUMN     "visual" TEXT;

-- CreateTable
CREATE TABLE "studio_voices" (
    "id" TEXT NOT NULL,
    "engine" TEXT NOT NULL DEFAULT 'vieneu',
    "name" TEXT NOT NULL,
    "gender" TEXT NOT NULL,
    "region" TEXT,
    "description" TEXT,
    "is_cloned" BOOLEAN NOT NULL DEFAULT false,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "synced_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "studio_voices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "studio_voice_preferences" (
    "user_id" TEXT NOT NULL,
    "default_voice_id" TEXT,
    "default_speed" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "favorites" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "studio_voice_preferences_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "studio_voice_preferences" ADD CONSTRAINT "studio_voice_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

