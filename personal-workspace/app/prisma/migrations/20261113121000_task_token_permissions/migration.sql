-- AlterTable: add permissions TEXT[] column
ALTER TABLE "task_api_tokens" ADD COLUMN "permissions" TEXT[];

-- Data migration: migrate old roles to permissions
UPDATE "task_api_tokens"
SET "permissions" = CASE
  WHEN "role" = 'planner' THEN ARRAY['planner', 'reviewer']::TEXT[]
  WHEN "role" = 'executor' THEN ARRAY['executor']::TEXT[]
  ELSE ARRAY['planner', 'reviewer']::TEXT[]
END;

-- Make permissions NOT NULL
ALTER TABLE "task_api_tokens" ALTER COLUMN "permissions" SET NOT NULL;

-- Drop old check constraint and role column
ALTER TABLE "task_api_tokens" DROP CONSTRAINT IF EXISTS "task_api_tokens_agent_check";
ALTER TABLE "task_api_tokens" DROP COLUMN "role";

-- Add check constraints on permissions and agent
ALTER TABLE "task_api_tokens" ADD CONSTRAINT "task_api_tokens_permissions_check" CHECK (
  cardinality("permissions") > 0 AND
  "permissions" <@ ARRAY['planner', 'reviewer', 'executor']::TEXT[]
);

ALTER TABLE "task_api_tokens" ADD CONSTRAINT "task_api_tokens_agent_check" CHECK (
  ('executor' = ANY("permissions") AND "agent" IS NOT NULL AND char_length("agent") <= 64 AND "agent" ~ '^[a-z][a-z0-9-]*$')
  OR
  (NOT ('executor' = ANY("permissions")) AND "agent" IS NULL)
);
