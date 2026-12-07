-- CreateTable
CREATE TABLE "learn_quiz_attempts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "wrong_ids" JSONB NOT NULL,
    "correct" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learn_quiz_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "learn_quiz_attempts_user_id_lesson_id_created_at_idx" ON "learn_quiz_attempts"("user_id", "lesson_id", "created_at");

-- AddForeignKey
ALTER TABLE "learn_quiz_attempts" ADD CONSTRAINT "learn_quiz_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
