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

