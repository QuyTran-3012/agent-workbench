ALTER TABLE "studio_videos"
  ADD COLUMN "visual_mood_id" TEXT,
  ADD COLUMN "visual_preset_id" TEXT;

ALTER TABLE "studio_scenes"
  ADD COLUMN "visual_mood_id" TEXT,
  ADD COLUMN "visual_preset_id" TEXT;

CREATE INDEX "studio_videos_visual_mood_id_idx" ON "studio_videos"("visual_mood_id");
CREATE INDEX "studio_videos_visual_preset_id_idx" ON "studio_videos"("visual_preset_id");
CREATE INDEX "studio_scenes_visual_mood_id_idx" ON "studio_scenes"("visual_mood_id");
CREATE INDEX "studio_scenes_visual_preset_id_idx" ON "studio_scenes"("visual_preset_id");
