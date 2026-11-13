-- CreateTable
CREATE TABLE "api_provider_models" (
    "id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "model_key" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "api_provider_models_pkey" PRIMARY KEY ("id")
);

-- Add columns to studio_ai_settings
ALTER TABLE "studio_ai_settings" ADD COLUMN "selected_provider_id" TEXT;
ALTER TABLE "studio_ai_settings" ADD COLUMN "selected_model_id" TEXT;

-- CreateIndex
CREATE INDEX "api_provider_models_provider_id_idx" ON "api_provider_models"("provider_id");

-- CreateIndex
CREATE UNIQUE INDEX "api_provider_models_provider_id_model_key_key" ON "api_provider_models"("provider_id", "model_key");

-- CreateIndex
CREATE INDEX "studio_ai_settings_selected_provider_id_idx" ON "studio_ai_settings"("selected_provider_id");

-- CreateIndex
CREATE INDEX "studio_ai_settings_selected_model_id_idx" ON "studio_ai_settings"("selected_model_id");

-- AddForeignKey
ALTER TABLE "api_provider_models" ADD CONSTRAINT "api_provider_models_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "api_providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_ai_settings" ADD CONSTRAINT "studio_ai_settings_selected_provider_id_fkey" FOREIGN KEY ("selected_provider_id") REFERENCES "api_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_ai_settings" ADD CONSTRAINT "studio_ai_settings_selected_model_id_fkey" FOREIGN KEY ("selected_model_id") REFERENCES "api_provider_models"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Data migration: Di chuyển default_model cũ sang ApiProviderModel đầu tiên cho các AI provider
INSERT INTO "api_provider_models" ("id", "provider_id", "name", "model_key", "is_enabled", "created_at", "updated_at")
SELECT
    gen_random_uuid()::text,
    p."id",
    COALESCE(NULLIF(p."default_model", ''), 'gpt-4o'),
    COALESCE(NULLIF(p."default_model", ''), 'gpt-4o'),
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "api_providers" p
WHERE p."provider_type" IN ('deepseek', 'openai_compatible')
  AND p."default_model" IS NOT NULL
  AND p."default_model" <> ''
  AND NOT EXISTS (
      SELECT 1 FROM "api_provider_models" m WHERE m."provider_id" = p."id"
  );

-- Link selected_provider_id & selected_model_id in studio_ai_settings from default AI provider if exists
UPDATE "studio_ai_settings" s
SET
    "selected_provider_id" = p."id",
    "selected_model_id" = (
        SELECT m."id"
        FROM "api_provider_models" m
        WHERE m."provider_id" = p."id"
        ORDER BY m."created_at" ASC
        LIMIT 1
    )
FROM "api_providers" p
WHERE s."user_id" = p."user_id"
  AND p."is_default_ai" = true
  AND s."selected_provider_id" IS NULL;
