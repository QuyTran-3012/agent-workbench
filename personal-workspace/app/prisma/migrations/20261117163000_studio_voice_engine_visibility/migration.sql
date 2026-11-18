ALTER TABLE "studio_voice_preferences"
  ADD COLUMN "enabled_voice_engines" TEXT[] NOT NULL DEFAULT ARRAY['vieneu', 'elevenlabs']::TEXT[];
