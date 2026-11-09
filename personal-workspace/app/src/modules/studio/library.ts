import { prisma } from "@/server/db"

export type LibraryKind = "character" | "setting"

export type LibraryItemView = {
  id: string
  kind: LibraryKind
  slug: string
  name: string
  description: string
  imageAssetId: string | null
  usedBy: number
}

export function slugifyLibraryName(name: string): string {
  const withoutAccents = name
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

  const slug = withoutAccents
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

  return slug || "item"
}

export async function listLibrary(
  userId: string,
  kind: LibraryKind
): Promise<LibraryItemView[]> {
  const items = await prisma.studioLibraryItem.findMany({
    where: { userId, kind },
    orderBy: { createdAt: "asc" },
  })

  if (items.length === 0) {
    return []
  }

  const scenes = await prisma.studioScene.findMany({
    where: { video: { userId } },
    select: { videoId: true, characterIds: true, settingId: true },
  })

  return items.map((item) => {
    const videoIds = new Set<string>()
    for (const scene of scenes) {
      if (
        scene.settingId === item.id ||
        (Array.isArray(scene.characterIds) &&
          scene.characterIds.includes(item.id))
      ) {
        videoIds.add(scene.videoId)
      }
    }

    return {
      id: item.id,
      kind: item.kind as LibraryKind,
      slug: item.slug,
      name: item.name,
      description: item.description,
      imageAssetId: item.imageAssetId,
      usedBy: videoIds.size,
    }
  })
}
