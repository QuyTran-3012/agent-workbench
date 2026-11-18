ALTER TABLE "studio_scenes"
  ADD COLUMN "transition_mode" TEXT NOT NULL DEFAULT 'continue',
  ADD COLUMN "image_prompt" TEXT;
ALTER TABLE "studio_scenes" ADD CONSTRAINT "studio_scenes_transition_mode_check"
  CHECK ("transition_mode" IN ('continue', 'cut'));
ALTER TABLE "studio_scene_images" ADD COLUMN "prompt" TEXT;
ALTER TABLE "studio_clips" ADD COLUMN "sent_prompt" TEXT;
