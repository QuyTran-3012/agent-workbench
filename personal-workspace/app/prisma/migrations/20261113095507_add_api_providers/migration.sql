-- CreateTable
CREATE TABLE "api_providers" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "provider_type" TEXT NOT NULL,
    "base_url" TEXT NOT NULL,
    "default_model" TEXT,
    "api_key_enc" TEXT,
    "api_key_last4" TEXT,
    "status" TEXT NOT NULL DEFAULT 'configured',
    "error_message" TEXT,
    "description" TEXT,
    "last_tested_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "api_providers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "api_providers_user_id_idx" ON "api_providers"("user_id");

-- CreateIndex
CREATE INDEX "api_providers_user_id_provider_type_idx" ON "api_providers"("user_id", "provider_type");

-- AddForeignKey
ALTER TABLE "api_providers" ADD CONSTRAINT "api_providers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
