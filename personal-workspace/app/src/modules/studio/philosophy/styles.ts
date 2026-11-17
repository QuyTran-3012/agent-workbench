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
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [])

export async function listStylePresets(db: Pick<PrismaClient, "studioStylePreset">): Promise<StyleView[]> {
  const rows = await db.studioStylePreset.findMany({ where: { isActive: true }, orderBy: { id: "asc" } })
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category,
    detailsStyle: r.detailsStyle,
    suitableFor: strings(r.suitableFor),
    palette: strings(r.colorPalette),
    previewImage: r.previewImage,
    masterPrompt: r.masterPrompt,
    negativePrompt: r.negativePrompt,
    lighting: r.lighting,
    composition: r.composition,
  }))
}
