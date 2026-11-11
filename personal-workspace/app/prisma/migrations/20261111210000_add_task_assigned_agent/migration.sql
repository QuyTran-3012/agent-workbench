ALTER TABLE "tasks" ADD COLUMN "assigned_agent" TEXT;
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assigned_agent_check"
  CHECK ("assigned_agent" IS NULL OR (char_length("assigned_agent") <= 64 AND "assigned_agent" ~ '^[a-z][a-z0-9-]*$'));
CREATE INDEX "tasks_owner_id_assigned_agent_archived_at_status_idx"
  ON "tasks" ("owner_id", "assigned_agent", "archived_at", "status");
