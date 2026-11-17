"use server"

import { revalidatePath } from "next/cache"

import { isAdmin } from "@/modules/access/is-admin"
import { prisma } from "@/server/db"
import { getSessionUser } from "@/server/session"

import { SCRIPT_PROMPT_KEYS, validateScriptPrompt, type ScriptPromptKey } from "./script-prompt"
import { saveScriptPrompt } from "./script-prompt-store"

export type ScriptPromptActionResult =
  | { ok: true }
  | { ok: false; code: "FORBIDDEN" | "INVALID" | "EMPTY" | "TOO_LONG" | "MISSING_PLACEHOLDER"; missing?: string[] }

/** Chỉ admin được sửa prompt kịch bản; kiểm quyền ở đây, không dựa vào việc UI ẩn form. */
export async function saveScriptPromptAction(key: string, content: string): Promise<ScriptPromptActionResult> {
  const user = await getSessionUser()
  if (!user || !isAdmin(user)) return { ok: false, code: "FORBIDDEN" }
  if (!(SCRIPT_PROMPT_KEYS as readonly string[]).includes(key) || typeof content !== "string") {
    return { ok: false, code: "INVALID" }
  }
  const checked = validateScriptPrompt(key as ScriptPromptKey, content)
  if (!checked.ok) return checked
  await saveScriptPrompt(prisma, key as ScriptPromptKey, content, user.id)
  revalidatePath("/youtube/settings")
  revalidatePath("/youtube/new")
  return { ok: true }
}
