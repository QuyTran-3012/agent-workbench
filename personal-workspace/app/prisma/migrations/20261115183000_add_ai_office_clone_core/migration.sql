-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_projects" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "repo_root" TEXT NOT NULL,
    "default_branch" TEXT NOT NULL DEFAULT 'main',
    "protected_branches" JSONB NOT NULL DEFAULT '["main"]',
    "concurrency_limit" INTEGER NOT NULL DEFAULT 1,
    "deploy_config" JSONB,
    "owner_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_office_clone_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_requests" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'web',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "workflow_id" TEXT,
    "requires_ui" BOOLEAN NOT NULL DEFAULT false,
    "state" TEXT NOT NULL DEFAULT 'DRAFT',
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_office_clone_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_plans" (
    "id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "plan_version" INTEGER NOT NULL DEFAULT 1,
    "digest" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "artifact_dir" TEXT,
    "created_by_run_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_office_clone_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_tasks" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "phase" TEXT NOT NULL DEFAULT 'planning',
    "assigned_role" TEXT NOT NULL DEFAULT 'developer',
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "state" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "branch" TEXT,
    "worktree_path" TEXT,
    "linked_task_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_office_clone_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_task_dependencies" (
    "task_id" TEXT NOT NULL,
    "depends_on_task_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_office_clone_task_dependencies_pkey" PRIMARY KEY ("task_id","depends_on_task_id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_task_runs" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "idempotency_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "profile_snapshot" JSONB,
    "policy_snapshot" JSONB,
    "started_at" TIMESTAMPTZ(6),
    "ended_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_office_clone_task_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_agent_runs" (
    "id" TEXT NOT NULL,
    "task_run_id" TEXT,
    "request_id" TEXT,
    "stage" TEXT NOT NULL,
    "cli" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "pid" INTEGER,
    "session_id" TEXT,
    "exit_code" INTEGER,
    "heartbeat_at" TIMESTAMPTZ(6),
    "status" TEXT NOT NULL DEFAULT 'running',
    "error_kind" TEXT,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_office_clone_agent_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_events" (
    "id" BIGSERIAL NOT NULL,
    "project_id" TEXT NOT NULL,
    "request_id" TEXT,
    "task_id" TEXT,
    "run_id" TEXT,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_office_clone_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_handoffs" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "from_run_id" TEXT NOT NULL,
    "from_role" TEXT NOT NULL,
    "to_role" TEXT NOT NULL,
    "artifacts" JSONB NOT NULL DEFAULT '[]',
    "claimed_checks" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'created',
    "validated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_office_clone_handoffs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_approvals" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "plan_version" INTEGER,
    "digest" TEXT NOT NULL,
    "task_ids" JSONB NOT NULL DEFAULT '[]',
    "actor_id" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'web',
    "action" TEXT NOT NULL DEFAULT 'approve',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_office_clone_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_artifacts" (
    "id" TEXT NOT NULL,
    "task_id" TEXT,
    "plan_id" TEXT,
    "path" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "produced_by_run_id" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_office_clone_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_office_clone_audit_logs" (
    "id" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_office_clone_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ai_office_clone_projects_key_key" ON "ai_office_clone_projects"("key");
CREATE INDEX IF NOT EXISTS "ai_office_clone_projects_owner_id_idx" ON "ai_office_clone_projects"("owner_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_requests_project_id_idx" ON "ai_office_clone_requests"("project_id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_requests_project_id_state_idx" ON "ai_office_clone_requests"("project_id", "state");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ai_office_clone_plans_request_id_plan_version_key" ON "ai_office_clone_plans"("request_id", "plan_version");
CREATE INDEX IF NOT EXISTS "ai_office_clone_plans_request_id_idx" ON "ai_office_clone_plans"("request_id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_plans_digest_idx" ON "ai_office_clone_plans"("digest");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ai_office_clone_tasks_project_id_key_key" ON "ai_office_clone_tasks"("project_id", "key");
CREATE INDEX IF NOT EXISTS "ai_office_clone_tasks_project_id_idx" ON "ai_office_clone_tasks"("project_id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_tasks_plan_id_idx" ON "ai_office_clone_tasks"("plan_id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_tasks_state_idx" ON "ai_office_clone_tasks"("state");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_task_dependencies_depends_on_task_id_idx" ON "ai_office_clone_task_dependencies"("depends_on_task_id");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ai_office_clone_task_runs_idempotency_key_key" ON "ai_office_clone_task_runs"("idempotency_key");
CREATE UNIQUE INDEX IF NOT EXISTS "ai_office_clone_task_runs_task_id_attempt_key" ON "ai_office_clone_task_runs"("task_id", "attempt");
CREATE INDEX IF NOT EXISTS "ai_office_clone_task_runs_task_id_idx" ON "ai_office_clone_task_runs"("task_id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_task_runs_status_idx" ON "ai_office_clone_task_runs"("status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_agent_runs_task_run_id_idx" ON "ai_office_clone_agent_runs"("task_run_id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_agent_runs_request_id_idx" ON "ai_office_clone_agent_runs"("request_id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_agent_runs_heartbeat_at_idx" ON "ai_office_clone_agent_runs"("heartbeat_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_events_task_id_id_idx" ON "ai_office_clone_events"("task_id", "id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_events_project_id_id_idx" ON "ai_office_clone_events"("project_id", "id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_events_request_id_id_idx" ON "ai_office_clone_events"("request_id", "id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_handoffs_task_id_idx" ON "ai_office_clone_handoffs"("task_id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_handoffs_from_run_id_idx" ON "ai_office_clone_handoffs"("from_run_id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_handoffs_status_idx" ON "ai_office_clone_handoffs"("status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_approvals_target_id_scope_idx" ON "ai_office_clone_approvals"("target_id", "scope");
CREATE INDEX IF NOT EXISTS "ai_office_clone_approvals_target_id_plan_version_digest_idx" ON "ai_office_clone_approvals"("target_id", "plan_version", "digest");
CREATE INDEX IF NOT EXISTS "ai_office_clone_approvals_actor_id_idx" ON "ai_office_clone_approvals"("actor_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_artifacts_task_id_idx" ON "ai_office_clone_artifacts"("task_id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_artifacts_plan_id_idx" ON "ai_office_clone_artifacts"("plan_id");
CREATE INDEX IF NOT EXISTS "ai_office_clone_artifacts_sha256_idx" ON "ai_office_clone_artifacts"("sha256");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_office_clone_audit_logs_action_idx" ON "ai_office_clone_audit_logs"("action");
CREATE INDEX IF NOT EXISTS "ai_office_clone_audit_logs_target_idx" ON "ai_office_clone_audit_logs"("target");
CREATE INDEX IF NOT EXISTS "ai_office_clone_audit_logs_created_at_idx" ON "ai_office_clone_audit_logs"("created_at" DESC);

-- AddForeignKey
ALTER TABLE "ai_office_clone_projects" ADD CONSTRAINT "ai_office_clone_projects_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_requests" ADD CONSTRAINT "ai_office_clone_requests_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "ai_office_clone_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_plans" ADD CONSTRAINT "ai_office_clone_plans_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "ai_office_clone_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_tasks" ADD CONSTRAINT "ai_office_clone_tasks_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "ai_office_clone_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_tasks" ADD CONSTRAINT "ai_office_clone_tasks_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "ai_office_clone_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_task_dependencies" ADD CONSTRAINT "ai_office_clone_task_dependencies_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "ai_office_clone_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_task_dependencies" ADD CONSTRAINT "ai_office_clone_task_dependencies_depends_on_task_id_fkey" FOREIGN KEY ("depends_on_task_id") REFERENCES "ai_office_clone_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_task_runs" ADD CONSTRAINT "ai_office_clone_task_runs_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "ai_office_clone_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_agent_runs" ADD CONSTRAINT "ai_office_clone_agent_runs_task_run_id_fkey" FOREIGN KEY ("task_run_id") REFERENCES "ai_office_clone_task_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_agent_runs" ADD CONSTRAINT "ai_office_clone_agent_runs_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "ai_office_clone_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_events" ADD CONSTRAINT "ai_office_clone_events_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "ai_office_clone_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_events" ADD CONSTRAINT "ai_office_clone_events_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "ai_office_clone_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_events" ADD CONSTRAINT "ai_office_clone_events_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "ai_office_clone_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_handoffs" ADD CONSTRAINT "ai_office_clone_handoffs_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "ai_office_clone_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_artifacts" ADD CONSTRAINT "ai_office_clone_artifacts_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "ai_office_clone_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_office_clone_artifacts" ADD CONSTRAINT "ai_office_clone_artifacts_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "ai_office_clone_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
