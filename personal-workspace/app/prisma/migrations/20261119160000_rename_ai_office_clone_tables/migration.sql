-- Migration: 20261119160000_rename_ai_office_clone_tables
-- Description: Rename AI Office tables from ai_office_clone_* to ai_office_*,
-- and rename associated primary keys, foreign keys, unique constraints, indexes, and sequences.

-- ============================================================================
-- 1. Rename Sequence
-- ============================================================================
ALTER SEQUENCE IF EXISTS "ai_office_clone_events_id_seq" RENAME TO "ai_office_events_id_seq";

-- ============================================================================
-- 2. Rename Tables
-- ============================================================================
ALTER TABLE "ai_office_clone_projects" RENAME TO "ai_office_projects";
ALTER TABLE "ai_office_clone_requests" RENAME TO "ai_office_requests";
ALTER TABLE "ai_office_clone_plans" RENAME TO "ai_office_plans";
ALTER TABLE "ai_office_clone_tasks" RENAME TO "ai_office_tasks";
ALTER TABLE "ai_office_clone_task_dependencies" RENAME TO "ai_office_task_dependencies";
ALTER TABLE "ai_office_clone_task_runs" RENAME TO "ai_office_task_runs";
ALTER TABLE "ai_office_clone_agent_runs" RENAME TO "ai_office_agent_runs";
ALTER TABLE "ai_office_clone_events" RENAME TO "ai_office_events";
ALTER TABLE "ai_office_clone_handoffs" RENAME TO "ai_office_handoffs";
ALTER TABLE "ai_office_clone_approvals" RENAME TO "ai_office_approvals";
ALTER TABLE "ai_office_clone_artifacts" RENAME TO "ai_office_artifacts";
ALTER TABLE "ai_office_clone_audit_logs" RENAME TO "ai_office_audit_logs";
ALTER TABLE "ai_office_clone_cli_checks" RENAME TO "ai_office_cli_checks";
ALTER TABLE "ai_office_clone_agent_profiles" RENAME TO "ai_office_agent_profiles";
ALTER TABLE "ai_office_clone_telegram_callbacks" RENAME TO "ai_office_telegram_callbacks";
ALTER TABLE "ai_office_clone_skill_registry" RENAME TO "ai_office_skill_registry";
ALTER TABLE "ai_office_clone_releases" RENAME TO "ai_office_releases";
ALTER TABLE "ai_office_clone_deployments" RENAME TO "ai_office_deployments";

-- ============================================================================
-- 3. Rename Primary Key Constraints
-- ============================================================================
ALTER TABLE "ai_office_projects" RENAME CONSTRAINT "ai_office_clone_projects_pkey" TO "ai_office_projects_pkey";
ALTER TABLE "ai_office_requests" RENAME CONSTRAINT "ai_office_clone_requests_pkey" TO "ai_office_requests_pkey";
ALTER TABLE "ai_office_plans" RENAME CONSTRAINT "ai_office_clone_plans_pkey" TO "ai_office_plans_pkey";
ALTER TABLE "ai_office_tasks" RENAME CONSTRAINT "ai_office_clone_tasks_pkey" TO "ai_office_tasks_pkey";
ALTER TABLE "ai_office_task_dependencies" RENAME CONSTRAINT "ai_office_clone_task_dependencies_pkey" TO "ai_office_task_dependencies_pkey";
ALTER TABLE "ai_office_task_runs" RENAME CONSTRAINT "ai_office_clone_task_runs_pkey" TO "ai_office_task_runs_pkey";
ALTER TABLE "ai_office_agent_runs" RENAME CONSTRAINT "ai_office_clone_agent_runs_pkey" TO "ai_office_agent_runs_pkey";
ALTER TABLE "ai_office_events" RENAME CONSTRAINT "ai_office_clone_events_pkey" TO "ai_office_events_pkey";
ALTER TABLE "ai_office_handoffs" RENAME CONSTRAINT "ai_office_clone_handoffs_pkey" TO "ai_office_handoffs_pkey";
ALTER TABLE "ai_office_approvals" RENAME CONSTRAINT "ai_office_clone_approvals_pkey" TO "ai_office_approvals_pkey";
ALTER TABLE "ai_office_artifacts" RENAME CONSTRAINT "ai_office_clone_artifacts_pkey" TO "ai_office_artifacts_pkey";
ALTER TABLE "ai_office_audit_logs" RENAME CONSTRAINT "ai_office_clone_audit_logs_pkey" TO "ai_office_audit_logs_pkey";
ALTER TABLE "ai_office_cli_checks" RENAME CONSTRAINT "ai_office_clone_cli_checks_pkey" TO "ai_office_cli_checks_pkey";
ALTER TABLE "ai_office_agent_profiles" RENAME CONSTRAINT "ai_office_clone_agent_profiles_pkey" TO "ai_office_agent_profiles_pkey";
ALTER TABLE "ai_office_telegram_callbacks" RENAME CONSTRAINT "ai_office_clone_telegram_callbacks_pkey" TO "ai_office_telegram_callbacks_pkey";
ALTER TABLE "ai_office_skill_registry" RENAME CONSTRAINT "ai_office_clone_skill_registry_pkey" TO "ai_office_skill_registry_pkey";
ALTER TABLE "ai_office_releases" RENAME CONSTRAINT "ai_office_clone_releases_pkey" TO "ai_office_releases_pkey";
ALTER TABLE "ai_office_deployments" RENAME CONSTRAINT "ai_office_clone_deployments_pkey" TO "ai_office_deployments_pkey";

-- ============================================================================
-- 4. Rename Foreign Key Constraints
-- ============================================================================
ALTER TABLE "ai_office_projects" RENAME CONSTRAINT "ai_office_clone_projects_owner_id_fkey" TO "ai_office_projects_owner_id_fkey";

ALTER TABLE "ai_office_requests" RENAME CONSTRAINT "ai_office_clone_requests_project_id_fkey" TO "ai_office_requests_project_id_fkey";

ALTER TABLE "ai_office_plans" RENAME CONSTRAINT "ai_office_clone_plans_request_id_fkey" TO "ai_office_plans_request_id_fkey";

ALTER TABLE "ai_office_tasks" RENAME CONSTRAINT "ai_office_clone_tasks_project_id_fkey" TO "ai_office_tasks_project_id_fkey";
ALTER TABLE "ai_office_tasks" RENAME CONSTRAINT "ai_office_clone_tasks_plan_id_fkey" TO "ai_office_tasks_plan_id_fkey";

ALTER TABLE "ai_office_task_dependencies" RENAME CONSTRAINT "ai_office_clone_task_dependencies_task_id_fkey" TO "ai_office_task_dependencies_task_id_fkey";
ALTER TABLE "ai_office_task_dependencies" RENAME CONSTRAINT "ai_office_clone_task_dependencies_depends_on_task_id_fkey" TO "ai_office_task_dependencies_depends_on_task_id_fkey";

ALTER TABLE "ai_office_task_runs" RENAME CONSTRAINT "ai_office_clone_task_runs_task_id_fkey" TO "ai_office_task_runs_task_id_fkey";

ALTER TABLE "ai_office_agent_runs" RENAME CONSTRAINT "ai_office_clone_agent_runs_task_run_id_fkey" TO "ai_office_agent_runs_task_run_id_fkey";
ALTER TABLE "ai_office_agent_runs" RENAME CONSTRAINT "ai_office_clone_agent_runs_request_id_fkey" TO "ai_office_agent_runs_request_id_fkey";

ALTER TABLE "ai_office_events" RENAME CONSTRAINT "ai_office_clone_events_project_id_fkey" TO "ai_office_events_project_id_fkey";
ALTER TABLE "ai_office_events" RENAME CONSTRAINT "ai_office_clone_events_request_id_fkey" TO "ai_office_events_request_id_fkey";
ALTER TABLE "ai_office_events" RENAME CONSTRAINT "ai_office_clone_events_task_id_fkey" TO "ai_office_events_task_id_fkey";

ALTER TABLE "ai_office_handoffs" RENAME CONSTRAINT "ai_office_clone_handoffs_task_id_fkey" TO "ai_office_handoffs_task_id_fkey";

ALTER TABLE "ai_office_artifacts" RENAME CONSTRAINT "ai_office_clone_artifacts_task_id_fkey" TO "ai_office_artifacts_task_id_fkey";
ALTER TABLE "ai_office_artifacts" RENAME CONSTRAINT "ai_office_clone_artifacts_plan_id_fkey" TO "ai_office_artifacts_plan_id_fkey";

ALTER TABLE "ai_office_agent_profiles" RENAME CONSTRAINT "ai_office_clone_agent_profiles_project_id_fkey" TO "ai_office_agent_profiles_project_id_fkey";

ALTER TABLE "ai_office_releases" RENAME CONSTRAINT "ai_office_clone_releases_task_id_fkey" TO "ai_office_releases_task_id_fkey";

ALTER TABLE "ai_office_deployments" RENAME CONSTRAINT "ai_office_clone_deployments_release_id_fkey" TO "ai_office_deployments_release_id_fkey";

-- ============================================================================
-- 5. Rename Unique Indexes
-- ============================================================================
ALTER INDEX IF EXISTS "ai_office_clone_projects_key_key" RENAME TO "ai_office_projects_key_key";
ALTER INDEX IF EXISTS "ai_office_clone_plans_request_id_plan_version_key" RENAME TO "ai_office_plans_request_id_plan_version_key";
ALTER INDEX IF EXISTS "ai_office_clone_tasks_project_id_key_key" RENAME TO "ai_office_tasks_project_id_key_key";
ALTER INDEX IF EXISTS "ai_office_clone_task_runs_idempotency_key_key" RENAME TO "ai_office_task_runs_idempotency_key_key";
ALTER INDEX IF EXISTS "ai_office_clone_task_runs_task_id_attempt_key" RENAME TO "ai_office_task_runs_task_id_attempt_key";
ALTER INDEX IF EXISTS "ai_office_clone_agent_profiles_project_id_stage_role_key" RENAME TO "ai_office_agent_profiles_project_id_stage_role_key";
ALTER INDEX IF EXISTS "ai_office_clone_telegram_callbacks_nonce_key" RENAME TO "ai_office_telegram_callbacks_nonce_key";
ALTER INDEX IF EXISTS "ai_office_clone_skill_registry_skill_id_cli_version_key" RENAME TO "ai_office_skill_registry_skill_id_cli_version_key";
ALTER INDEX IF EXISTS "ai_office_clone_releases_idempotency_key_key" RENAME TO "ai_office_releases_idempotency_key_key";
ALTER INDEX IF EXISTS "ai_office_clone_deployments_release_id_attempt_key" RENAME TO "ai_office_deployments_release_id_attempt_key";

-- ============================================================================
-- 6. Rename Non-Unique Indexes
-- ============================================================================
ALTER INDEX IF EXISTS "ai_office_clone_projects_owner_id_idx" RENAME TO "ai_office_projects_owner_id_idx";

ALTER INDEX IF EXISTS "ai_office_clone_requests_project_id_idx" RENAME TO "ai_office_requests_project_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_requests_project_id_state_idx" RENAME TO "ai_office_requests_project_id_state_idx";

ALTER INDEX IF EXISTS "ai_office_clone_plans_request_id_idx" RENAME TO "ai_office_plans_request_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_plans_digest_idx" RENAME TO "ai_office_plans_digest_idx";

ALTER INDEX IF EXISTS "ai_office_clone_tasks_project_id_idx" RENAME TO "ai_office_tasks_project_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_tasks_plan_id_idx" RENAME TO "ai_office_tasks_plan_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_tasks_state_idx" RENAME TO "ai_office_tasks_state_idx";

ALTER INDEX IF EXISTS "ai_office_clone_task_dependencies_depends_on_task_id_idx" RENAME TO "ai_office_task_dependencies_depends_on_task_id_idx";

ALTER INDEX IF EXISTS "ai_office_clone_task_runs_task_id_idx" RENAME TO "ai_office_task_runs_task_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_task_runs_status_idx" RENAME TO "ai_office_task_runs_status_idx";

ALTER INDEX IF EXISTS "ai_office_clone_agent_runs_task_run_id_idx" RENAME TO "ai_office_agent_runs_task_run_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_agent_runs_request_id_idx" RENAME TO "ai_office_agent_runs_request_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_agent_runs_heartbeat_at_idx" RENAME TO "ai_office_agent_runs_heartbeat_at_idx";

ALTER INDEX IF EXISTS "ai_office_clone_events_task_id_id_idx" RENAME TO "ai_office_events_task_id_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_events_project_id_id_idx" RENAME TO "ai_office_events_project_id_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_events_request_id_id_idx" RENAME TO "ai_office_events_request_id_id_idx";

ALTER INDEX IF EXISTS "ai_office_clone_handoffs_task_id_idx" RENAME TO "ai_office_handoffs_task_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_handoffs_from_run_id_idx" RENAME TO "ai_office_handoffs_from_run_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_handoffs_status_idx" RENAME TO "ai_office_handoffs_status_idx";

ALTER INDEX IF EXISTS "ai_office_clone_approvals_target_id_scope_idx" RENAME TO "ai_office_approvals_target_id_scope_idx";
ALTER INDEX IF EXISTS "ai_office_clone_approvals_target_id_plan_version_digest_idx" RENAME TO "ai_office_approvals_target_id_plan_version_digest_idx";
ALTER INDEX IF EXISTS "ai_office_clone_approvals_actor_id_idx" RENAME TO "ai_office_approvals_actor_id_idx";

ALTER INDEX IF EXISTS "ai_office_clone_artifacts_task_id_idx" RENAME TO "ai_office_artifacts_task_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_artifacts_plan_id_idx" RENAME TO "ai_office_artifacts_plan_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_artifacts_sha256_idx" RENAME TO "ai_office_artifacts_sha256_idx";

ALTER INDEX IF EXISTS "ai_office_clone_audit_logs_action_idx" RENAME TO "ai_office_audit_logs_action_idx";
ALTER INDEX IF EXISTS "ai_office_clone_audit_logs_target_idx" RENAME TO "ai_office_audit_logs_target_idx";
ALTER INDEX IF EXISTS "ai_office_clone_audit_logs_created_at_idx" RENAME TO "ai_office_audit_logs_created_at_idx";

ALTER INDEX IF EXISTS "ai_office_clone_cli_checks_cli_checked_at_idx" RENAME TO "ai_office_cli_checks_cli_checked_at_idx";
ALTER INDEX IF EXISTS "ai_office_clone_cli_checks_checked_at_idx" RENAME TO "ai_office_cli_checks_checked_at_idx";

ALTER INDEX IF EXISTS "ai_office_clone_agent_profiles_project_id_idx" RENAME TO "ai_office_agent_profiles_project_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_agent_profiles_stage_role_idx" RENAME TO "ai_office_agent_profiles_stage_role_idx";

ALTER INDEX IF EXISTS "ai_office_clone_telegram_callbacks_chat_user_id_idx" RENAME TO "ai_office_telegram_callbacks_chat_user_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_telegram_callbacks_expires_at_idx" RENAME TO "ai_office_telegram_callbacks_expires_at_idx";
ALTER INDEX IF EXISTS "ai_office_clone_telegram_callbacks_used_at_idx" RENAME TO "ai_office_telegram_callbacks_used_at_idx";

ALTER INDEX IF EXISTS "ai_office_clone_releases_task_id_idx" RENAME TO "ai_office_releases_task_id_idx";
ALTER INDEX IF EXISTS "ai_office_clone_releases_state_idx" RENAME TO "ai_office_releases_state_idx";

ALTER INDEX IF EXISTS "ai_office_clone_deployments_result_started_at_idx" RENAME TO "ai_office_deployments_result_started_at_idx";
