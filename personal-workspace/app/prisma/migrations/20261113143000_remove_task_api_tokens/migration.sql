-- DropForeignKey
ALTER TABLE "task_api_tokens" DROP CONSTRAINT IF EXISTS "task_api_tokens_owner_id_fkey";

-- DropTable
DROP TABLE IF EXISTS "task_api_tokens";
