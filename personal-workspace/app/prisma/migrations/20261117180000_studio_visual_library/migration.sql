-- CreateTable
CREATE TABLE "studio_visual_moods" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "source_key" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "group_name" TEXT NOT NULL,
    "description_vi" TEXT NOT NULL,
    "keywords_en" JSONB NOT NULL DEFAULT '[]',
    "pacing" TEXT NOT NULL,
    "music_direction" TEXT NOT NULL,
    "suitable_for" JSONB NOT NULL DEFAULT '[]',
    "mood_prompt_en" TEXT NOT NULL,
    "source_image_path" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "studio_visual_moods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "studio_visual_combination_presets" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "source_key" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "style_id" TEXT NOT NULL,
    "mood_id" TEXT NOT NULL,
    "description_vi" TEXT NOT NULL,
    "suitable_for" JSONB NOT NULL DEFAULT '[]',
    "palette_description" TEXT NOT NULL,
    "lighting" TEXT NOT NULL,
    "camera_motion" TEXT NOT NULL,
    "texture" TEXT NOT NULL,
    "pacing" TEXT NOT NULL,
    "music_direction" TEXT NOT NULL,
    "prompt_en" TEXT NOT NULL,
    "negative_prompt_en" TEXT,
    "recommended_shot_seconds" TEXT NOT NULL,
    "recommended_video_seconds" TEXT NOT NULL,
    "aspect_ratios" JSONB NOT NULL DEFAULT '[]',
    "source_image_path" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "studio_visual_combination_presets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "studio_visual_moods_slug_key" ON "studio_visual_moods"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "studio_visual_moods_source_key_source_id_key" ON "studio_visual_moods"("source_key", "source_id");

-- CreateIndex
CREATE INDEX "studio_visual_moods_group_name_idx" ON "studio_visual_moods"("group_name");

-- CreateIndex
CREATE UNIQUE INDEX "studio_visual_combination_presets_slug_key" ON "studio_visual_combination_presets"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "studio_visual_combination_presets_source_key_source_id_key" ON "studio_visual_combination_presets"("source_key", "source_id");

-- CreateIndex
CREATE INDEX "studio_visual_combination_presets_style_id_idx" ON "studio_visual_combination_presets"("style_id");

-- CreateIndex
CREATE INDEX "studio_visual_combination_presets_mood_id_idx" ON "studio_visual_combination_presets"("mood_id");

-- AddForeignKey
ALTER TABLE "studio_visual_combination_presets" ADD CONSTRAINT "studio_visual_combination_presets_style_id_fkey" FOREIGN KEY ("style_id") REFERENCES "style_presets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_visual_combination_presets" ADD CONSTRAINT "studio_visual_combination_presets_mood_id_fkey" FOREIGN KEY ("mood_id") REFERENCES "studio_visual_moods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
