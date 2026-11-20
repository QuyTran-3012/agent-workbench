ALTER TABLE "ai_office_agent_runs"
  ADD COLUMN "input_tokens" INTEGER,
  ADD COLUMN "output_tokens" INTEGER,
  ADD COLUMN "cached_tokens" INTEGER,
  ADD COLUMN "cost_usd" DOUBLE PRECISION;
