ALTER TABLE "studio_ai_settings" ADD COLUMN "image_provider_id" TEXT, ADD COLUMN "image_model_id" TEXT;
CREATE INDEX "studio_ai_settings_image_provider_id_idx" ON "studio_ai_settings"("image_provider_id");
CREATE INDEX "studio_ai_settings_image_model_id_idx" ON "studio_ai_settings"("image_model_id");
ALTER TABLE "studio_ai_settings" ADD CONSTRAINT "studio_ai_settings_image_provider_id_fkey" FOREIGN KEY ("image_provider_id") REFERENCES "api_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "studio_ai_settings" ADD CONSTRAINT "studio_ai_settings_image_model_id_fkey" FOREIGN KEY ("image_model_id") REFERENCES "api_provider_models"("id") ON DELETE SET NULL ON UPDATE CASCADE;
