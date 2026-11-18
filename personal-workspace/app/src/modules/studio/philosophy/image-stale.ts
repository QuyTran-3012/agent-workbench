import type { Prisma, PrismaClient } from "@/generated/prisma/client"
import { buildImagePrompt, frameRatio } from "./image-prompt"

type ImageScene = {
  imageAssetId: string | null
  imageStyleKey: string | null
  styleId: string | null
  imagePrompt?: string | null
}

/** Uploaded images are independent of AI inputs. Legacy AI images retain their style-only check. */
export function isImageStale(s: ImageScene, videoStyleId: string | null, expectedPrompt?: string): boolean {
  if (!s.imageAssetId || s.imageStyleKey == null) return false
  if (s.imageStyleKey !== (s.styleId ?? videoStyleId ?? "")) return true
  const normalize = (p: string) => p.replace(/\s+/g, " ").trim()
  return Boolean(s.imagePrompt && expectedPrompt !== undefined && normalize(s.imagePrompt) !== normalize(expectedPrompt))
}

/** Resolve once so stage, preview, render and image requests use identical inputs. */
export async function imagePromptsForScenes(
  db: Pick<PrismaClient | Prisma.TransactionClient, "studioStylePreset">,
  video: { styleId: string | null; aspect: string; layout: string },
  scenes: Array<ImageScene & { id: string; visual: string | null }>,
): Promise<Map<string, string>> {
  const tracked = scenes.filter((s) => s.imagePrompt)
  if (!tracked.length) return new Map()
  const ids = [...new Set(tracked.map((s) => s.styleId ?? video.styleId).filter((id): id is string => Boolean(id)))]
  const styles = new Map((ids.length ? await db.studioStylePreset.findMany({ where: { id: { in: ids } } }) : []).map((s) => [s.id, s]))
  const aspect = video.aspect === "16:9" ? "16:9" : "9:16"
  return new Map(tracked.map((s) => [s.id, buildImagePrompt(s.visual ?? "", styles.get(s.styleId ?? video.styleId ?? ""), aspect, frameRatio(video.layout, aspect))]))
}

