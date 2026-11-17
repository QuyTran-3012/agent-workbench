-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_cli_checks" (
    "id" TEXT NOT NULL,
    "cli" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "binary_path" TEXT,
    "version" TEXT,
    "expected_version" TEXT,
    "auth_ok" BOOLEAN,
    "status" TEXT NOT NULL,
    "duration_ms" INTEGER NOT NULL,
    "error" TEXT,
    "checked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_office_clone_cli_checks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_cli_checks_cli_checked_at_idx" ON "ai_office_clone_cli_checks"("cli", "checked_at" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_cli_checks_checked_at_idx" ON "ai_office_clone_cli_checks"("checked_at" DESC);
