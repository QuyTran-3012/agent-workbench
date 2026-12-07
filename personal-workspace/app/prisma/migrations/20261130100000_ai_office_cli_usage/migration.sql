-- Latest 5-hour and weekly usage windows per CLI, written by the AI Office worker
CREATE TABLE "ai_office_cli_usage" (
    "cli" TEXT NOT NULL,
    "windows" JSONB NOT NULL DEFAULT '[]',
    "error" TEXT,
    "checked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_office_cli_usage_pkey" PRIMARY KEY ("cli")
);
