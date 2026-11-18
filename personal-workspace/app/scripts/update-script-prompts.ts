import "dotenv/config"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import type { PrismaClient } from "../src/generated/prisma/client"
import {
  SCRIPT_PROMPT_KEYS,
  validateScriptPrompt,
  type ScriptPromptKey,
} from "../src/modules/studio/script-prompt"

type Tx = Pick<PrismaClient, "studioScriptPrompt">
type Db = { $transaction: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T> }

export type UpdateResult = "updated" | "unchanged" | "conflict"

/** Chỉ ghi khi DB còn đúng bản cũ đã sao lưu; admin đã sửa tay thì không đè. */
export function updateScriptPrompt(
  db: Db,
  key: ScriptPromptKey,
  expectedOld: string,
  next: string
): Promise<UpdateResult> {
  return db.$transaction(async (tx) => {
    const row = await tx.studioScriptPrompt.findUnique({ where: { key } })
    if (!row) return "conflict"
    if (row.content === next) return "unchanged"
    if (row.content !== expectedOld) return "conflict"
    const updated = await tx.studioScriptPrompt.updateMany({
      where: { key, content: expectedOld },
      data: { content: next },
    })
    return updated.count === 1 ? "updated" : "conflict"
  })
}

export function assertAllValid(items: { key: ScriptPromptKey; next: string }[]) {
  for (const { key, next } of items) {
    const check = validateScriptPrompt(key, next)
    if (!check.ok) throw new Error(`${key}: bản mới không hợp lệ (${check.code})`)
  }
}

const FILES: Record<ScriptPromptKey, string> = {
  muse_script: "muse-script.md",
  philosophy_system: "philosophy-system.md",
}

const lines = (s: string) => s.split("\n").length

function parseArgs(args: string[]) {
  let backupDir: string | undefined
  let apply = false
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--backup-dir" && i + 1 < args.length) backupDir = args[++i]
    else if (args[i].startsWith("--backup-dir=")) backupDir = args[i].slice("--backup-dir=".length)
    else if (args[i] === "--apply") apply = true
  }
  return { backupDir, apply }
}

async function run() {
  const { backupDir, apply } = parseArgs(process.argv.slice(2))
  if (!backupDir) throw new Error("Thiếu --backup-dir <thư mục sao lưu bản cũ>")
  const { prisma } = await import("../src/server/db")

  const items = SCRIPT_PROMPT_KEYS.map((key) => ({
    key,
    old: readFileSync(path.join(backupDir, FILES[key]), "utf8"),
    next: readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "studio-prompts", FILES[key]), "utf8").replace(/\n$/, ""),
  }))
  // Kiểm tra hết trước khi ghi DB để không cập nhật dở.
  assertAllValid(items)

  for (const { key, old, next } of items) {

    let result: UpdateResult
    if (apply) {
      result = await updateScriptPrompt(prisma as never, key, old, next)
    } else {
      // Dry-run: chỉ đọc, dự đoán đúng như updateScriptPrompt.
      const row = await prisma.studioScriptPrompt.findUnique({ where: { key } })
      result = !row ? "conflict" : row.content === next ? "unchanged" : row.content === old ? "updated" : "conflict"
    }
    console.log(
      `${key}: ${lines(old)} -> ${lines(next)} dòng; ${apply ? "kết quả" : "dự kiến (dry-run)"}: ${result}`
    )
  }
}

const isMain =
  Boolean(process.argv[1]) &&
  process.argv[1].replace(/\\/g, "/").endsWith("scripts/update-script-prompts.ts")

if (isMain) {
  run()
    .catch((err) => {
      console.error(`Lỗi: ${err instanceof Error ? err.message : String(err)}`)
      process.exitCode = 1
    })
    .finally(async () => {
      try {
        const { prisma } = await import("../src/server/db")
        await prisma.$disconnect()
      } catch {
        // ignore
      }
    })
}
