-- CreateTable
CREATE TABLE "studio_scene_images" (
    "id" TEXT NOT NULL,
    "scene_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "style_key" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "studio_scene_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "studio_scene_images_scene_id_created_at_idx" ON "studio_scene_images"("scene_id", "created_at");

-- AddForeignKey
ALTER TABLE "studio_scene_images" ADD CONSTRAINT "studio_scene_images_scene_id_fkey" FOREIGN KEY ("scene_id") REFERENCES "studio_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
