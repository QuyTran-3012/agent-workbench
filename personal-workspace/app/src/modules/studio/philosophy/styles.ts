import type { PrismaClient } from "@/generated/prisma/client"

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
    let previewImage = ""
    if (typeof rawMeta.previewImage === "string" && rawMeta.previewImage.trim()) {
      previewImage = rawMeta.previewImage.trim()
    } else if (rawMeta.previewStatus === "copied") {
      previewImage = `/style-presets/${r.id}.jpg`
    }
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
    let previewImage = ""
    if (typeof rawMeta.previewImage === "string" && rawMeta.previewImage.trim()) {
      previewImage = rawMeta.previewImage.trim()
    } else if (rawMeta.previewStatus === "copied") {
      previewImage = `/style-presets/${r.id}.jpg`
    }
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
    }
  })
}

