ALTER TABLE "studio_voice_preferences"
  ADD COLUMN "enabled_voice_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
