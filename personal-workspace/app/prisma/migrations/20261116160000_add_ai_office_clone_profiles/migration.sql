-- AlterTable: add version to ai_office_clone_projects
ALTER TABLE "ai_office_clone_projects" ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable: ai_office_clone_agent_profiles
CREATE TABLE IF NOT EXISTS "ai_office_clone_agent_profiles" (
    "id" TEXT NOT NULL,
    "project_id" TEXT,
    "stage" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "cli" TEXT NOT NULL,
    "model" TEXT,
    "effort" TEXT,
    "skills" JSONB NOT NULL DEFAULT '[]',
    "permissions" JSONB NOT NULL DEFAULT '{}',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_office_clone_agent_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateUniqueIndex with NULLS NOT DISTINCT
CREATE UNIQUE INDEX IF NOT EXISTS "ai_office_clone_agent_profiles_project_id_stage_role_key" 
ON "ai_office_clone_agent_profiles" ("project_id", "stage", "role") NULLS NOT DISTINCT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_agent_profiles_project_id_idx" 
ON "ai_office_clone_agent_profiles" ("project_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_agent_profiles_stage_role_idx" 
ON "ai_office_clone_agent_profiles" ("stage", "role");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ai_office_clone_agent_profiles_project_id_fkey'
    ) THEN
        ALTER TABLE "ai_office_clone_agent_profiles"
        ADD CONSTRAINT "ai_office_clone_agent_profiles_project_id_fkey"
        FOREIGN KEY ("project_id") REFERENCES "ai_office_clone_projects"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
