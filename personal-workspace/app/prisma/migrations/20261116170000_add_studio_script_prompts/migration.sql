-- CreateTable
CREATE TABLE "studio_script_prompts" (
    "key" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "updated_by" TEXT,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "studio_script_prompts_pkey" PRIMARY KEY ("key")
);
