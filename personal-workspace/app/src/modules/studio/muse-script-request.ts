import type { PrismaClient, StudioVideo } from "@/generated/prisma/client"

import { buildScriptPrompt, type ScriptPromptLibraryItem } from "./script-prompt"
import { getScriptPrompts } from "./script-prompt-store"

export type MuseRequestVideo = Pick<
  StudioVideo,
  "userId" | "idea" | "sourceKind" | "style" | "targetSeconds" | "aspect" | "language" | "characterIds" | "settingIds"
>

/** Một đường dựng prompt Muse cho Rewrite và fallback của worker; chỉ lấy mục đã chọn của đúng user. */
export async function buildMuseScriptPromptForVideo(
  db: Pick<PrismaClient, "studioLibraryItem" | "studioScriptPrompt">,
  video: MuseRequestVideo,
): Promise<string> {
  const characterIds = video.characterIds ?? []
  const settingIds = video.settingIds ?? []
  const [items, prompts] = await Promise.all([
    db.studioLibraryItem.findMany({
      where: { userId: video.userId, id: { in: [...characterIds, ...settingIds] } },
    }),
    getScriptPrompts(db),
  ])
  const pick = (ids: string[], kind: string): ScriptPromptLibraryItem[] =>
    ids.flatMap((id) => {
      const it = items.find((i) => i.id === id && i.kind === kind)
      return it ? [{ slug: it.slug, name: it.name, description: it.description }] : []
    })

  return buildScriptPrompt(
    {
      content: video.idea,
      sourceKind: video.sourceKind === "script" ? "script" : "idea",
      style: video.style,
      targetSeconds: video.targetSeconds ?? null,
      aspect: video.aspect === "16:9" ? "16:9" : "9:16",
      language: video.language === "en" ? "en" : "vi",
      characters: pick(characterIds, "character"),
      settings: pick(settingIds, "setting"),
    },
    prompts.muse,
  )
}
