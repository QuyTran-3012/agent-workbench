-- CreateTable
CREATE TABLE "prompt_sources" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "base_url" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "schedule_enabled" BOOLEAN NOT NULL DEFAULT false,
    "schedule_cron" TEXT,
    "schedule_hour" INTEGER,
    "schedule_minute" INTEGER,
    "schedule_timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "download_images_on_sync" BOOLEAN NOT NULL DEFAULT false,
    "cursor_json" JSONB,
    "cursor_updated_at" TIMESTAMPTZ(6),
    "last_checked_at" TIMESTAMPTZ(6),
    "last_successful_sync_at" TIMESTAMPTZ(6),
    "last_new_found_at" TIMESTAMPTZ(6),
    "next_run_at" TIMESTAMPTZ(6),
    "last_error_summary" TEXT,
    "config_json" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "prompt_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prompt_entries" (
    "id" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "source_identity" TEXT NOT NULL,
    "identity_kind" TEXT NOT NULL,
    "identity_review_status" TEXT NOT NULL DEFAULT 'ok',
    "legacy_id" TEXT,
    "canonical_url" TEXT NOT NULL,
    "source_urls" JSONB NOT NULL DEFAULT '[]',
    "original_post_url" TEXT,
    "slug" TEXT NOT NULL,
    "collection_pack_slug" TEXT,
    "collection_title" TEXT,
    "collection_url" TEXT,
    "collection_child_key" TEXT,
    "collection_child_key_source" TEXT,
    "collection_child_url" TEXT,
    "raw_title" TEXT NOT NULL,
    "title_generated" BOOLEAN NOT NULL DEFAULT false,
    "display_title" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "auto_normalized_type" TEXT NOT NULL,
    "normalized_type" TEXT NOT NULL,
    "source_model" TEXT,
    "source_models" JSONB NOT NULL DEFAULT '[]',
    "auto_normalized_model" TEXT,
    "normalized_model" TEXT,
    "language" TEXT,
    "author_name" TEXT,
    "author_url" TEXT,
    "prompt_excerpt" TEXT NOT NULL DEFAULT '',
    "search_text" TEXT NOT NULL DEFAULT '',
    "auto_content_status" TEXT NOT NULL DEFAULT 'valid',
    "content_status" TEXT NOT NULL DEFAULT 'valid',
    "content_warnings" JSONB NOT NULL DEFAULT '[]',
    "media_summary_status" TEXT NOT NULL DEFAULT 'none',
    "has_local_media" BOOLEAN NOT NULL DEFAULT false,
    "current_revision_id" TEXT,
    "current_revision_number" INTEGER NOT NULL DEFAULT 0,
    "current_content_hash" TEXT,
    "source_created_at" TIMESTAMPTZ(6),
    "source_updated_at" TIMESTAMPTZ(6),
    "first_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_baseline_import" BOOLEAN NOT NULL DEFAULT false,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMPTZ(6),
    "archived_by_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "prompt_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prompt_revisions" (
    "id" TEXT NOT NULL,
    "prompt_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "prompt_text" TEXT NOT NULL,
    "description" TEXT,
    "content_hash" TEXT NOT NULL,
    "content_hash_version" INTEGER NOT NULL DEFAULT 1,
    "raw_metadata" JSONB NOT NULL,
    "source_created_at" TIMESTAMPTZ(6),
    "source_created_at_raw" TEXT,
    "source_updated_at" TIMESTAMPTZ(6),
    "source_updated_at_raw" TEXT,
    "scraped_at" TIMESTAMPTZ(6) NOT NULL,
    "scraped_at_raw" TEXT,
    "batch_id" TEXT,
    "source_run_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prompt_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prompt_admin_overrides" (
    "prompt_id" TEXT NOT NULL,
    "title_override" TEXT,
    "type_override" TEXT,
    "model_override" TEXT,
    "content_status_override" TEXT,
    "reason" TEXT,
    "updated_by_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "prompt_admin_overrides_pkey" PRIMARY KEY ("prompt_id")
);

-- CreateTable
CREATE TABLE "prompt_categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_normalized" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prompt_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prompt_entry_categories" (
    "prompt_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "is_manual" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "prompt_entry_categories_pkey" PRIMARY KEY ("prompt_id","category_id")
);

-- CreateTable
CREATE TABLE "prompt_tags" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_normalized" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prompt_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prompt_entry_tags" (
    "prompt_id" TEXT NOT NULL,
    "tag_id" TEXT NOT NULL,
    "is_manual" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "prompt_entry_tags_pkey" PRIMARY KEY ("prompt_id","tag_id")
);

-- CreateTable
CREATE TABLE "prompt_user_states" (
    "user_id" TEXT NOT NULL,
    "prompt_id" TEXT NOT NULL,
    "is_favorite" BOOLEAN NOT NULL DEFAULT false,
    "favorited_at" TIMESTAMPTZ(6),
    "note" TEXT,
    "note_updated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "prompt_user_states_pkey" PRIMARY KEY ("user_id","prompt_id")
);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "media_kind" TEXT NOT NULL,
    "mime_type" TEXT,
    "byte_size" BIGINT,
    "sha256" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "last_error" TEXT,
    "last_checked_at" TIMESTAMPTZ(6),
    "idempotency_key" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prompt_media" (
    "id" TEXT NOT NULL,
    "revision_id" TEXT NOT NULL,
    "asset_id" TEXT,
    "media_key" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "remote_url" TEXT,
    "raw_remote_url" TEXT,
    "cdn_original_url" TEXT,
    "legacy_relative_path" TEXT,
    "expected_mime" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "mapping_confidence" TEXT NOT NULL DEFAULT 'exact',
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "prompt_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crawl_batches" (
    "id" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "trigger_type" TEXT NOT NULL DEFAULT 'manual',
    "triggered_by_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "idempotency_key" TEXT,
    "scheduled_slot" TIMESTAMPTZ(6),
    "cancel_requested_at" TIMESTAMPTZ(6),
    "cancel_requested_by_id" TEXT,
    "discovered_count" INTEGER NOT NULL DEFAULT 0,
    "processed_count" INTEGER NOT NULL DEFAULT 0,
    "created_count" INTEGER NOT NULL DEFAULT 0,
    "updated_count" INTEGER NOT NULL DEFAULT 0,
    "unchanged_count" INTEGER NOT NULL DEFAULT 0,
    "needs_review_count" INTEGER NOT NULL DEFAULT 0,
    "media_ready_count" INTEGER NOT NULL DEFAULT 0,
    "media_pending_count" INTEGER NOT NULL DEFAULT 0,
    "media_missing_count" INTEGER NOT NULL DEFAULT 0,
    "media_failed_count" INTEGER NOT NULL DEFAULT 0,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "restricted_count" INTEGER NOT NULL DEFAULT 0,
    "request_json" JSONB,
    "error_summary" TEXT,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "crawl_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crawl_source_runs" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "phase" TEXT NOT NULL DEFAULT 'discovery',
    "scheduled_slot" TIMESTAMPTZ(6),
    "cursor_json" JSONB,
    "checkpoint_json" JSONB,
    "lease_token" TEXT,
    "lease_expires_at" TIMESTAMPTZ(6),
    "heartbeat_at" TIMESTAMPTZ(6),
    "worker_id" TEXT,
    "discovered_count" INTEGER NOT NULL DEFAULT 0,
    "processed_count" INTEGER NOT NULL DEFAULT 0,
    "created_count" INTEGER NOT NULL DEFAULT 0,
    "updated_count" INTEGER NOT NULL DEFAULT 0,
    "unchanged_count" INTEGER NOT NULL DEFAULT 0,
    "needs_review_count" INTEGER NOT NULL DEFAULT 0,
    "media_ready_count" INTEGER NOT NULL DEFAULT 0,
    "media_pending_count" INTEGER NOT NULL DEFAULT 0,
    "media_missing_count" INTEGER NOT NULL DEFAULT 0,
    "media_failed_count" INTEGER NOT NULL DEFAULT 0,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "restricted_count" INTEGER NOT NULL DEFAULT 0,
    "error_code" TEXT,
    "error_summary" TEXT,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "crawl_source_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crawl_work_items" (
    "id" TEXT NOT NULL,
    "source_run_id" TEXT NOT NULL,
    "item_key" TEXT NOT NULL,
    "source_identity" TEXT,
    "target_url" TEXT,
    "operation" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "next_attempt_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_token" TEXT,
    "lease_expires_at" TIMESTAMPTZ(6),
    "error_code" TEXT,
    "error_message" TEXT,
    "payload_json" JSONB,
    "result_json" JSONB,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "crawl_work_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crawl_events" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "source_run_id" TEXT,
    "source_id" TEXT,
    "work_item_id" TEXT,
    "level" TEXT NOT NULL,
    "event_code" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "details_json" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crawl_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "prompt_sources_key_key" ON "prompt_sources"("key");

-- CreateIndex
CREATE INDEX "prompt_sources_enabled_next_run_at_idx" ON "prompt_sources"("enabled", "next_run_at");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_entries_current_revision_id_key" ON "prompt_entries"("current_revision_id");

-- CreateIndex
CREATE INDEX "prompt_entries_source_id_normalized_type_last_seen_at_id_idx" ON "prompt_entries"("source_id", "normalized_type", "last_seen_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "prompt_entries_archived_at_last_seen_at_id_idx" ON "prompt_entries"("archived_at", "last_seen_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "prompt_entries_archived_at_first_seen_at_id_idx" ON "prompt_entries"("archived_at", "first_seen_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "prompt_entries_archived_at_source_id_last_seen_at_id_idx" ON "prompt_entries"("archived_at", "source_id", "last_seen_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "prompt_entries_archived_at_normalized_type_last_seen_at_id_idx" ON "prompt_entries"("archived_at", "normalized_type", "last_seen_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "prompt_entries_archived_at_normalized_model_last_seen_at_id_idx" ON "prompt_entries"("archived_at", "normalized_model", "last_seen_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "prompt_entries_archived_at_content_status_media_summary_sta_idx" ON "prompt_entries"("archived_at", "content_status", "media_summary_status", "last_seen_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "prompt_entries_archived_at_source_created_at_last_seen_at_i_idx" ON "prompt_entries"("archived_at", "source_created_at" DESC, "last_seen_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "prompt_entries_identity_review_status_idx" ON "prompt_entries"("identity_review_status");

-- CreateIndex
CREATE INDEX "prompt_entries_source_id_legacy_id_idx" ON "prompt_entries"("source_id", "legacy_id");

-- CreateIndex
CREATE INDEX "prompt_entries_collection_pack_slug_collection_child_key_idx" ON "prompt_entries"("collection_pack_slug", "collection_child_key");

-- CreateIndex
CREATE INDEX "prompt_entries_current_content_hash_idx" ON "prompt_entries"("current_content_hash");

-- CreateIndex
CREATE INDEX "prompt_entries_archived_by_id_idx" ON "prompt_entries"("archived_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_entries_source_id_source_identity_key" ON "prompt_entries"("source_id", "source_identity");

-- CreateIndex
CREATE INDEX "prompt_revisions_prompt_id_created_at_idx" ON "prompt_revisions"("prompt_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "prompt_revisions_content_hash_idx" ON "prompt_revisions"("content_hash");

-- CreateIndex
CREATE INDEX "prompt_revisions_batch_id_idx" ON "prompt_revisions"("batch_id");

-- CreateIndex
CREATE INDEX "prompt_revisions_source_run_id_idx" ON "prompt_revisions"("source_run_id");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_revisions_prompt_id_version_key" ON "prompt_revisions"("prompt_id", "version");

-- CreateIndex
CREATE INDEX "prompt_admin_overrides_updated_by_id_idx" ON "prompt_admin_overrides"("updated_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_categories_name_normalized_key" ON "prompt_categories"("name_normalized");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_categories_slug_key" ON "prompt_categories"("slug");

-- CreateIndex
CREATE INDEX "prompt_entry_categories_category_id_prompt_id_idx" ON "prompt_entry_categories"("category_id", "prompt_id");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_tags_name_normalized_key" ON "prompt_tags"("name_normalized");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_tags_slug_key" ON "prompt_tags"("slug");

-- CreateIndex
CREATE INDEX "prompt_entry_tags_tag_id_prompt_id_idx" ON "prompt_entry_tags"("tag_id", "prompt_id");

-- CreateIndex
CREATE INDEX "prompt_user_states_prompt_id_idx" ON "prompt_user_states"("prompt_id");

-- CreateIndex
CREATE INDEX "prompt_user_states_user_id_is_favorite_updated_at_idx" ON "prompt_user_states"("user_id", "is_favorite", "updated_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_storage_key_key" ON "media_assets"("storage_key");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_idempotency_key_key" ON "media_assets"("idempotency_key");

-- CreateIndex
CREATE INDEX "media_assets_status_last_checked_at_idx" ON "media_assets"("status", "last_checked_at");

-- CreateIndex
CREATE INDEX "media_assets_sha256_idx" ON "media_assets"("sha256");

-- CreateIndex
CREATE INDEX "prompt_media_revision_id_role_position_idx" ON "prompt_media"("revision_id", "role", "position");

-- CreateIndex
CREATE INDEX "prompt_media_asset_id_idx" ON "prompt_media"("asset_id");

-- CreateIndex
CREATE INDEX "prompt_media_mapping_confidence_status_idx" ON "prompt_media"("mapping_confidence", "status");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_media_revision_id_media_key_key" ON "prompt_media"("revision_id", "media_key");

-- CreateIndex
CREATE UNIQUE INDEX "crawl_batches_idempotency_key_key" ON "crawl_batches"("idempotency_key");

-- CreateIndex
CREATE INDEX "crawl_batches_status_created_at_id_idx" ON "crawl_batches"("status", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "crawl_batches_mode_created_at_idx" ON "crawl_batches"("mode", "created_at" DESC);

-- CreateIndex
CREATE INDEX "crawl_batches_triggered_by_id_idx" ON "crawl_batches"("triggered_by_id");

-- CreateIndex
CREATE INDEX "crawl_batches_cancel_requested_by_id_idx" ON "crawl_batches"("cancel_requested_by_id");

-- CreateIndex
CREATE INDEX "crawl_source_runs_source_id_status_created_at_idx" ON "crawl_source_runs"("source_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "crawl_source_runs_status_lease_expires_at_idx" ON "crawl_source_runs"("status", "lease_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "crawl_source_runs_batch_id_source_id_key" ON "crawl_source_runs"("batch_id", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "crawl_source_runs_source_id_scheduled_slot_key" ON "crawl_source_runs"("source_id", "scheduled_slot");

-- CreateIndex
CREATE INDEX "crawl_work_items_status_next_attempt_at_idx" ON "crawl_work_items"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "crawl_work_items_source_run_id_status_next_attempt_at_idx" ON "crawl_work_items"("source_run_id", "status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "crawl_work_items_source_identity_idx" ON "crawl_work_items"("source_identity");

-- CreateIndex
CREATE UNIQUE INDEX "crawl_work_items_source_run_id_item_key_operation_key" ON "crawl_work_items"("source_run_id", "item_key", "operation");

-- CreateIndex
CREATE INDEX "crawl_events_batch_id_created_at_id_idx" ON "crawl_events"("batch_id", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "crawl_events_source_run_id_created_at_id_idx" ON "crawl_events"("source_run_id", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "crawl_events_source_id_created_at_idx" ON "crawl_events"("source_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "crawl_events_work_item_id_created_at_idx" ON "crawl_events"("work_item_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "crawl_events_level_created_at_idx" ON "crawl_events"("level", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "prompt_entries" ADD CONSTRAINT "prompt_entries_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "prompt_sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_entries" ADD CONSTRAINT "prompt_entries_archived_by_id_fkey" FOREIGN KEY ("archived_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_entries" ADD CONSTRAINT "prompt_entries_current_revision_id_fkey" FOREIGN KEY ("current_revision_id") REFERENCES "prompt_revisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_revisions" ADD CONSTRAINT "prompt_revisions_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "prompt_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_revisions" ADD CONSTRAINT "prompt_revisions_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "crawl_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_revisions" ADD CONSTRAINT "prompt_revisions_source_run_id_fkey" FOREIGN KEY ("source_run_id") REFERENCES "crawl_source_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_admin_overrides" ADD CONSTRAINT "prompt_admin_overrides_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "prompt_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_admin_overrides" ADD CONSTRAINT "prompt_admin_overrides_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_entry_categories" ADD CONSTRAINT "prompt_entry_categories_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "prompt_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_entry_categories" ADD CONSTRAINT "prompt_entry_categories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "prompt_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_entry_tags" ADD CONSTRAINT "prompt_entry_tags_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "prompt_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_entry_tags" ADD CONSTRAINT "prompt_entry_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "prompt_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_user_states" ADD CONSTRAINT "prompt_user_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_user_states" ADD CONSTRAINT "prompt_user_states_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "prompt_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_media" ADD CONSTRAINT "prompt_media_revision_id_fkey" FOREIGN KEY ("revision_id") REFERENCES "prompt_revisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_media" ADD CONSTRAINT "prompt_media_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crawl_batches" ADD CONSTRAINT "crawl_batches_triggered_by_id_fkey" FOREIGN KEY ("triggered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crawl_batches" ADD CONSTRAINT "crawl_batches_cancel_requested_by_id_fkey" FOREIGN KEY ("cancel_requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crawl_source_runs" ADD CONSTRAINT "crawl_source_runs_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "crawl_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crawl_source_runs" ADD CONSTRAINT "crawl_source_runs_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "prompt_sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crawl_work_items" ADD CONSTRAINT "crawl_work_items_source_run_id_fkey" FOREIGN KEY ("source_run_id") REFERENCES "crawl_source_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crawl_events" ADD CONSTRAINT "crawl_events_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "crawl_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crawl_events" ADD CONSTRAINT "crawl_events_source_run_id_fkey" FOREIGN KEY ("source_run_id") REFERENCES "crawl_source_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crawl_events" ADD CONSTRAINT "crawl_events_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "prompt_sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crawl_events" ADD CONSTRAINT "crawl_events_work_item_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "crawl_work_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Enable trigram indexing for multilingual substring search without vector storage
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Multilingual Full-Text Search (simple tokenization avoids language-specific stemming bugs across EN/VI/CJK)
CREATE INDEX "prompt_entries_search_fts_idx"
  ON "prompt_entries"
  USING GIN (to_tsvector('simple', "display_title" || ' ' || "search_text"));

-- Trigram indexes for substring / CJK / model identifier matching
CREATE INDEX "prompt_entries_display_title_trgm_idx"
  ON "prompt_entries"
  USING GIN ("display_title" gin_trgm_ops);

CREATE INDEX "prompt_entries_search_text_trgm_idx"
  ON "prompt_entries"
  USING GIN ("search_text" gin_trgm_ops);

-- Enforce at most one active writing pipeline per source
CREATE UNIQUE INDEX "crawl_source_runs_one_active_per_source_idx"
  ON "crawl_source_runs" ("source_id")
  WHERE "status" IN ('running', 'cancelling', 'waiting_for_user');

-- Domain integrity CHECK constraints
ALTER TABLE "prompt_sources"
  ADD CONSTRAINT "prompt_sources_key_check"
    CHECK ("key" IN ('meigen', 'prompthero', 'prompts-chat', 'youmind')),
  ADD CONSTRAINT "prompt_sources_schedule_hour_check"
    CHECK ("schedule_hour" IS NULL OR ("schedule_hour" >= 0 AND "schedule_hour" <= 23)),
  ADD CONSTRAINT "prompt_sources_schedule_minute_check"
    CHECK ("schedule_minute" IS NULL OR ("schedule_minute" >= 0 AND "schedule_minute" <= 59));

ALTER TABLE "prompt_entries"
  ADD CONSTRAINT "prompt_entries_identity_kind_check"
    CHECK ("identity_kind" IN ('site_id', 'route_site_id', 'pack_child_key', 'legacy_fallback')),
  ADD CONSTRAINT "prompt_entries_identity_review_status_check"
    CHECK ("identity_review_status" IN ('ok', 'needs_review')),
  ADD CONSTRAINT "prompt_entries_auto_normalized_type_check"
    CHECK ("auto_normalized_type" IN ('image', 'video', 'text', 'audio', 'website', 'skill', 'structured', 'taste', 'other')),
  ADD CONSTRAINT "prompt_entries_normalized_type_check"
    CHECK ("normalized_type" IN ('image', 'video', 'text', 'audio', 'website', 'skill', 'structured', 'taste', 'other')),
  ADD CONSTRAINT "prompt_entries_auto_content_status_check"
    CHECK ("auto_content_status" IN ('valid', 'incomplete', 'needs_review')),
  ADD CONSTRAINT "prompt_entries_content_status_check"
    CHECK ("content_status" IN ('valid', 'incomplete', 'needs_review')),
  ADD CONSTRAINT "prompt_entries_current_revision_number_check"
    CHECK ("current_revision_number" >= 0);

ALTER TABLE "prompt_revisions"
  ADD CONSTRAINT "prompt_revisions_version_check"
    CHECK ("version" >= 1),
  ADD CONSTRAINT "prompt_revisions_content_hash_version_check"
    CHECK ("content_hash_version" >= 1);

ALTER TABLE "media_assets"
  ADD CONSTRAINT "media_assets_status_check"
    CHECK ("status" IN ('pending', 'downloading', 'ready', 'missing', 'failed', 'restricted', 'not_available')),
  ADD CONSTRAINT "media_assets_byte_size_check"
    CHECK ("byte_size" IS NULL OR "byte_size" >= 0);

ALTER TABLE "prompt_media"
  ADD CONSTRAINT "prompt_media_role_check"
    CHECK ("role" IN ('image', 'video', 'thumbnail', 'derived_thumbnail')),
  ADD CONSTRAINT "prompt_media_status_check"
    CHECK ("status" IN ('pending', 'downloading', 'ready', 'missing', 'failed', 'restricted', 'not_available')),
  ADD CONSTRAINT "prompt_media_mapping_confidence_check"
    CHECK ("mapping_confidence" IN ('exact', 'derived', 'ambiguous')),
  ADD CONSTRAINT "prompt_media_position_check"
    CHECK ("position" >= 0);

ALTER TABLE "crawl_batches"
  ADD CONSTRAINT "crawl_batches_mode_check"
    CHECK ("mode" IN ('legacy_import', 'check_new', 'incremental_sync', 'reconcile_scan', 'retry_media')),
  ADD CONSTRAINT "crawl_batches_status_check"
    CHECK ("status" IN ('queued', 'running', 'succeeded', 'partial', 'failed', 'cancelled', 'cancelling', 'waiting_for_user'));

ALTER TABLE "crawl_source_runs"
  ADD CONSTRAINT "crawl_source_runs_mode_check"
    CHECK ("mode" IN ('legacy_import', 'check_new', 'incremental_sync', 'reconcile_scan', 'retry_media')),
  ADD CONSTRAINT "crawl_source_runs_status_check"
    CHECK ("status" IN ('queued', 'running', 'succeeded', 'partial', 'failed', 'cancelled', 'cancelling', 'waiting_for_user')),
  ADD CONSTRAINT "crawl_source_runs_phase_check"
    CHECK ("phase" IN ('discovery', 'extraction', 'normalization', 'media', 'reconciliation'));

ALTER TABLE "crawl_work_items"
  ADD CONSTRAINT "crawl_work_items_status_check"
    CHECK ("status" IN ('queued', 'running', 'succeeded', 'retry_wait', 'failed', 'skipped', 'cancelled')),
  ADD CONSTRAINT "crawl_work_items_attempt_check"
    CHECK ("attempt" >= 0),
  ADD CONSTRAINT "crawl_work_items_max_attempts_check"
    CHECK ("max_attempts" >= 1);

ALTER TABLE "crawl_events"
  ADD CONSTRAINT "crawl_events_level_check"
    CHECK ("level" IN ('debug', 'info', 'warn', 'error'));

