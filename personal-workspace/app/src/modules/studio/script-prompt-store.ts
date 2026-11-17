import type { PrismaClient } from "@/generated/prisma/client"

import type { ScriptPromptKey } from "./script-prompt"

type Db = Pick<PrismaClient, "studioScriptPrompt">

export type ScriptPrompts = { muse: string; philoSystem: string }

/** Prompt chỉ nằm trong bảng (seed bằng migration); thiếu dòng thì báo lỗi rõ thay vì dùng bản khác. */
export async function getScriptPrompts(db: Db): Promise<ScriptPrompts> {
  const rows = await db.studioScriptPrompt.findMany()
  const need = (key: ScriptPromptKey) => {
    const content = rows.find((r) => r.key === key)?.content
    if (!content?.trim()) throw new Error(`Thiếu prompt "${key}" trong bảng studio_script_prompts`)
    return content
  }
  return { muse: need("muse_script"), philoSystem: need("philosophy_system") }
}

export async function saveScriptPrompt(db: Db, key: ScriptPromptKey, content: string, userId: string): Promise<void> {
  await db.studioScriptPrompt.upsert({
    where: { key },
    create: { key, content, updatedBy: userId },
    update: { content, updatedBy: userId },
  })
}
