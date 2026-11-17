-- CreateTable: ai_office_clone_telegram_callbacks
CREATE TABLE IF NOT EXISTS "ai_office_clone_telegram_callbacks" (
    "id" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "chat_user_id" TEXT NOT NULL,
    "chat_id" TEXT,
    "action" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "payload" JSONB DEFAULT '{}',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_office_clone_telegram_callbacks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ai_office_clone_telegram_callbacks_nonce_key" 
ON "ai_office_clone_telegram_callbacks" ("nonce");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_telegram_callbacks_chat_user_id_idx" 
ON "ai_office_clone_telegram_callbacks" ("chat_user_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_telegram_callbacks_expires_at_idx" 
ON "ai_office_clone_telegram_callbacks" ("expires_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_telegram_callbacks_used_at_idx" 
ON "ai_office_clone_telegram_callbacks" ("used_at");
