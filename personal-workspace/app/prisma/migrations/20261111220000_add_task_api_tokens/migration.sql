CREATE TABLE "task_api_tokens" (
  "id" TEXT PRIMARY KEY,
  "owner_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL CHECK (char_length(btrim("name")) BETWEEN 1 AND 80),
  "role" TEXT NOT NULL CHECK ("role" IN ('planner', 'executor')),
  "agent" TEXT,
  "token_hash" TEXT NOT NULL UNIQUE CHECK ("token_hash" ~ '^[0-9a-f]{64}$'),
  "prefix" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "revoked_at" TIMESTAMPTZ(6),
  "last_used_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "task_api_tokens_agent_check" CHECK (
    ("role" = 'planner' AND "agent" IS NULL) OR
    ("role" = 'executor' AND "agent" IS NOT NULL AND char_length("agent") <= 64 AND "agent" ~ '^[a-z][a-z0-9-]*$')
  ),
  CONSTRAINT "task_api_tokens_expiry_check" CHECK ("expires_at" > "created_at")
);
CREATE INDEX "task_api_tokens_owner_id_created_at_idx" ON "task_api_tokens" ("owner_id", "created_at" DESC);
