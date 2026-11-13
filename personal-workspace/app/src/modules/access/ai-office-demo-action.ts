"use server"

import { isAdmin } from "@/modules/access/is-admin"
import { requireUser } from "@/server/session"

export async function runDeepSeekDemo(apiKey: string, prompt: string): Promise<{ ok: true; content: string } | { ok: false; error: string }> {
  if (!isAdmin(await requireUser())) return { ok: false, error: "FORBIDDEN" }
  if (typeof apiKey !== "string" || !apiKey.trim() || apiKey.length > 512 || typeof prompt !== "string" || !prompt.trim() || prompt.length > 2000) return { ok: false, error: "INVALID_INPUT" }

  try {
    const response = await fetch("https://modelapi.vn/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey.trim()}` },
      body: JSON.stringify({ model: "deepseek-v4.1-flash", messages: [{ role: "user", content: prompt.trim() }], max_tokens: 512, stream: false }),
      signal: AbortSignal.timeout(60000),
      cache: "no-store",
      redirect: "error",
    })
    if (!response.ok) return { ok: false, error: `HTTP_${response.status}` }
    const data: unknown = await response.json()
    const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]?.message?.content
    if (typeof content !== "string" || !content.trim()) return { ok: false, error: "EMPTY_RESPONSE" }
    return { ok: true, content: content.slice(0, 12000) }
  } catch {
    return { ok: false, error: "NETWORK_ERROR" }
  }
}
