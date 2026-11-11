-- CreateTable
CREATE TABLE "tasks" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "ticket_number" BIGSERIAL NOT NULL,
    "ticket_key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL DEFAULT 'task',
    "status" TEXT NOT NULL DEFAULT 'to_do',
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "priority_rank" INTEGER NOT NULL DEFAULT 2,
    "due_date" DATE,
    "version" INTEGER NOT NULL DEFAULT 1,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_labels" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_normalized" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_labels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_ticket_labels" (
    "task_id" TEXT NOT NULL,
    "label_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "task_ticket_labels_pkey" PRIMARY KEY ("task_id","label_id")
);

-- CreateTable
CREATE TABLE "task_checklist_items" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "task_checklist_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_comments" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_history" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "field" TEXT,
    "old_value" TEXT,
    "new_value" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tasks_ticket_number_key" ON "tasks"("ticket_number");

-- CreateIndex
CREATE UNIQUE INDEX "tasks_ticket_key_key" ON "tasks"("ticket_key");

-- CreateIndex
CREATE INDEX "tasks_owner_id_archived_at_updated_at_ticket_number_idx" ON "tasks"("owner_id", "archived_at", "updated_at" DESC, "ticket_number" DESC);

-- CreateIndex
CREATE INDEX "tasks_owner_id_archived_at_status_updated_at_ticket_number_idx" ON "tasks"("owner_id", "archived_at", "status", "updated_at" DESC, "ticket_number" DESC);

-- CreateIndex
CREATE INDEX "tasks_owner_id_archived_at_status_due_date_idx" ON "tasks"("owner_id", "archived_at", "status", "due_date");

-- CreateIndex
CREATE INDEX "tasks_owner_id_archived_at_due_date_priority_rank_ticket_nu_idx" ON "tasks"("owner_id", "archived_at", "due_date", "priority_rank" DESC, "ticket_number" ASC);

-- CreateIndex
CREATE INDEX "task_labels_owner_id_name_idx" ON "task_labels"("owner_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "task_labels_owner_id_name_normalized_key" ON "task_labels"("owner_id", "name_normalized");

-- CreateIndex
CREATE INDEX "task_ticket_labels_label_id_idx" ON "task_ticket_labels"("label_id");

-- CreateIndex
CREATE INDEX "task_checklist_items_task_id_position_idx" ON "task_checklist_items"("task_id", "position");

-- CreateIndex
CREATE INDEX "task_comments_task_id_created_at_idx" ON "task_comments"("task_id", "created_at");

-- CreateIndex
CREATE INDEX "task_comments_author_id_idx" ON "task_comments"("author_id");

-- CreateIndex
CREATE INDEX "task_history_task_id_created_at_id_idx" ON "task_history"("task_id", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "task_history_actor_id_idx" ON "task_history"("actor_id");

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_labels" ADD CONSTRAINT "task_labels_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_ticket_labels" ADD CONSTRAINT "task_ticket_labels_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_ticket_labels" ADD CONSTRAINT "task_ticket_labels_label_id_fkey" FOREIGN KEY ("label_id") REFERENCES "task_labels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_checklist_items" ADD CONSTRAINT "task_checklist_items_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_history" ADD CONSTRAINT "task_history_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_history" ADD CONSTRAINT "task_history_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Domain and integrity constraints
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_ticket_key_check" CHECK ("ticket_key" ~ '^TASK-[0-9]{3,}$');
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_title_check" CHECK (char_length(btrim("title")) BETWEEN 1 AND 200);
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_description_check" CHECK (char_length("description") <= 20000);
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_type_check" CHECK ("type" IN ('task', 'bug', 'improvement'));
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_status_check" CHECK ("status" IN ('backlog', 'to_do', 'in_progress', 'in_review', 'done'));
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_priority_check" CHECK (
    ("priority" = 'low' AND "priority_rank" = 1)
    OR ("priority" = 'medium' AND "priority_rank" = 2)
    OR ("priority" = 'high' AND "priority_rank" = 3)
    OR ("priority" = 'urgent' AND "priority_rank" = 4)
);
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_version_check" CHECK ("version" >= 1);

ALTER TABLE "task_labels" ADD CONSTRAINT "task_labels_name_check" CHECK (
    char_length(btrim("name")) BETWEEN 1 AND 40
    AND "name_normalized" = lower(btrim("name"))
);

ALTER TABLE "task_checklist_items" ADD CONSTRAINT "task_checklist_items_title_check" CHECK (char_length(btrim("title")) BETWEEN 1 AND 500);

ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_body_check" CHECK (char_length(btrim("body")) BETWEEN 1 AND 5000);

ALTER TABLE "task_history" ADD CONSTRAINT "task_history_action_check" CHECK (
    "action" IN (
        'created',
        'field_changed',
        'archived',
        'restored',
        'checklist_added',
        'checklist_updated',
        'checklist_toggled',
        'checklist_deleted',
        'comment_added'
    )
);
