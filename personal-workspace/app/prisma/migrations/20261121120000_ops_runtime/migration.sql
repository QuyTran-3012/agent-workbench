-- CreateTable
CREATE TABLE "ops_service_status" (
    "service_id" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "detail" TEXT,
    "started_at" TIMESTAMPTZ(6),
    "restart_count" INTEGER,
    "exit_code" INTEGER,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ops_service_status_pkey" PRIMARY KEY ("service_id")
);

-- CreateTable
CREATE TABLE "ops_commands" (
    "id" TEXT NOT NULL,
    "service_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "lines" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "requested_by" TEXT NOT NULL,
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "output" TEXT,
    "error" TEXT,

    CONSTRAINT "ops_commands_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ops_commands_status_requested_at_idx" ON "ops_commands"("status", "requested_at");

-- CreateIndex
CREATE INDEX "ops_commands_service_id_status_idx" ON "ops_commands"("service_id", "status");
