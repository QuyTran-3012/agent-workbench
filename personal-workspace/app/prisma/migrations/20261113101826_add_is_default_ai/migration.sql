-- AlterTable
ALTER TABLE "api_providers" ADD COLUMN     "is_default_ai" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "api_providers_user_id_is_default_ai_idx" ON "api_providers"("user_id", "is_default_ai");
