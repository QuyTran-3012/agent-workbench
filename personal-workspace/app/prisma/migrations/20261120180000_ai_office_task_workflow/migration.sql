-- AlterTable
ALTER TABLE "ai_office_tasks" ADD COLUMN "workflow_id" TEXT,
ADD COLUMN "requires_ui" BOOLEAN,
ADD COLUMN "workflow_reason" TEXT;
