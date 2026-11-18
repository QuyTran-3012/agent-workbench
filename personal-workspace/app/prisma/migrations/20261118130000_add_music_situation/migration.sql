ALTER TABLE "studio_music_tracks"
  ADD COLUMN "situation" TEXT;

CREATE INDEX "studio_music_tracks_situation_idx"
  ON "studio_music_tracks"("situation");
