import type { PrismaClient } from "@/generated/prisma/client"

export type StyleUsage = "image" | "video" | "both"

/** Phân nhóm biên tập cho thư viện; không đổi ID hay prompt gốc trong DB. */
export function styleUsageFor(category: string, id: string): StyleUsage {
  if (/^S\d+$/.test(id) || category === "illustration" || category === "landscape" || category === "nature-landscape" || category === "surreal-artistic") return "image"
  if (["digital-futuristic", "retro-nostalgic"].includes(category)) return "video"
  const sourceNumber = /^avlib-style-s(\d+)$/.exec(id)?.[1]
  if (sourceNumber) {
    const n = Number(sourceNumber)
    if (n >= 21 && n <= 36) return "image"
    if (n >= 41 && n <= 46) return "video"
  }
  return "both"
}

export function moodUsageFor(groupName: string, id = ""): StyleUsage {
  if (["Contemplative", "Dreamlike & Mystery"].includes(groupName)) return "image"
  if (["Dramatic & Adventure", "Modern & Energy"].includes(groupName)) return "video"
  const sourceNumber = /^avlib-mood-m(\d+)$/.exec(id)?.[1]
  if (sourceNumber) {
    const n = Number(sourceNumber)
    if ((n >= 16 && n <= 29)) return "image"
    if (n >= 30 && n <= 40) return "video"
  }
  return "both"
}

export function presetUsageFor(styleUsage: StyleUsage, moodUsage: StyleUsage): StyleUsage {
  return styleUsage === moodUsage ? styleUsage : "both"
}

export type StyleView = {
  id: string
  name: string
  category: string
  detailsStyle: string
  suitableFor: string[]
  palette: string[]
  previewImage: string
  masterPrompt: string
  negativePrompt: string | null
  lighting: string | null
  composition: string | null
  usage?: StyleUsage
  paletteDescription?: string
  sourceLabel?: string
}

export type MoodView = {
  id: string
  slug: string
  name: string
  groupName: string
  descriptionVi: string
  keywordsEn: string[]
  pacing: string
  musicDirection: string
  suitableFor: string[]
  moodPromptEn: string
  sourceImagePath: string
  previewImage: string
  usage?: StyleUsage
  sourceLabel?: string
}

export type CombinationPresetView = {
  id: string
  slug: string
  name: string
  styleId: string
  moodId: string
  descriptionVi: string
  suitableFor: string[]
  paletteDescription: string
  lighting: string
  cameraMotion: string
  texture: string
  pacing: string
  musicDirection: string
  promptEn: string
  negativePromptEn: string | null
  recommendedShotSeconds: string
  recommendedVideoSeconds: string
  aspectRatios: string[]
  sourceImagePath: string
  previewImage: string
  usage?: StyleUsage
  sourceLabel?: string
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [])

export function parseStyleMetadata(metadata: unknown): { paletteDescription?: string; sourceLabel: string } {
  const fallbackLabel = "Thư viện hiện có"
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return { sourceLabel: fallbackLabel }
  }

  const record = metadata as Record<string, unknown>
  let paletteDescription: string | undefined
  if (typeof record.paletteDescription === "string" && record.paletteDescription.trim()) {
    paletteDescription = record.paletteDescription.trim()
  }

  let sourceLabel = fallbackLabel
  const sourceId = typeof record.sourceId === "string" && record.sourceId.trim() ? record.sourceId.trim() : null
  const sourceKey = typeof record.sourceKey === "string" && record.sourceKey.trim() ? record.sourceKey.trim() : null

  if (sourceId) {
    sourceLabel = `Thư viện nhập (${sourceId})`
  } else if (sourceKey) {
    sourceLabel = "Thư viện nhập"
  }

  return {
    ...(paletteDescription ? { paletteDescription } : {}),
    sourceLabel,
  }
}

export async function listStylePresets(db: Pick<PrismaClient, "studioStylePreset">): Promise<StyleView[]> {
  const rows = await db.studioStylePreset.findMany({ where: { isActive: true }, orderBy: { id: "asc" } })
  return rows.map((r) => {
    const meta = parseStyleMetadata(r.metadata)
    return {
      id: r.id,
      name: r.name,
      category: r.category,
      detailsStyle: r.detailsStyle,
      suitableFor: strings(r.suitableFor),
      palette: strings(r.colorPalette),
      previewImage: typeof r.previewImage === "string" ? r.previewImage : "",
      masterPrompt: r.masterPrompt,
      negativePrompt: r.negativePrompt,
      lighting: r.lighting,
      composition: r.composition,
      usage: styleUsageFor(r.category, r.id),
      ...(meta.paletteDescription ? { paletteDescription: meta.paletteDescription } : {}),
      sourceLabel: meta.sourceLabel,
    }
  })
}

export async function listVisualMoods(db: Pick<PrismaClient, "studioVisualMood">): Promise<MoodView[]> {
  const rows = await db.studioVisualMood.findMany({ where: { isActive: true }, orderBy: { id: "asc" } })
  return rows.map((r) => {
    const meta = parseStyleMetadata(r.metadata)
    const rawMeta = (r.metadata && typeof r.metadata === "object" && !Array.isArray(r.metadata))
      ? (r.metadata as Record<string, unknown>)
      : {}
    const previewImage = typeof rawMeta.previewImage === "string" ? rawMeta.previewImage.trim() : ""
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      groupName: r.groupName,
      descriptionVi: r.descriptionVi,
      keywordsEn: strings(r.keywordsEn),
      pacing: r.pacing,
      musicDirection: r.musicDirection,
      suitableFor: strings(r.suitableFor),
      moodPromptEn: r.moodPromptEn,
      sourceImagePath: r.sourceImagePath,
      previewImage,
      sourceLabel: meta.sourceLabel,
      usage: moodUsageFor(r.groupName, r.id),
    }
  })
}

export async function listVisualPresets(db: Pick<PrismaClient, "studioVisualCombinationPreset">): Promise<CombinationPresetView[]> {
  const rows = await db.studioVisualCombinationPreset.findMany({ where: { isActive: true }, orderBy: { id: "asc" } })
  return rows.map((r) => {
    const meta = parseStyleMetadata(r.metadata)
    const rawMeta = (r.metadata && typeof r.metadata === "object" && !Array.isArray(r.metadata))
      ? (r.metadata as Record<string, unknown>)
      : {}
    const previewImage = typeof rawMeta.previewImage === "string" ? rawMeta.previewImage.trim() : ""
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      styleId: r.styleId,
      moodId: r.moodId,
      descriptionVi: r.descriptionVi,
      suitableFor: strings(r.suitableFor),
      paletteDescription: r.paletteDescription,
      lighting: r.lighting,
      cameraMotion: r.cameraMotion,
      texture: r.texture,
      pacing: r.pacing,
      musicDirection: r.musicDirection,
      promptEn: r.promptEn,
      negativePromptEn: r.negativePromptEn,
      recommendedShotSeconds: r.recommendedShotSeconds,
      recommendedVideoSeconds: r.recommendedVideoSeconds,
      aspectRatios: strings(r.aspectRatios),
      sourceImagePath: r.sourceImagePath,
      previewImage,
      sourceLabel: meta.sourceLabel,
      usage: presetUsageFor(styleUsageFor("", r.styleId), moodUsageFor("", r.moodId)),
    }
  })
}

