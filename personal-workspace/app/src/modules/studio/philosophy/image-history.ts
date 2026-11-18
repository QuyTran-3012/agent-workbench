import type { Prisma } from "@/generated/prisma/client"

export const MAX_IMAGE_HISTORY = 5

type Db = Pick<Prisma.TransactionClient, "studioSceneImage">

/**
 * Lưu ảnh vừa bị thay vào lịch sử của cảnh và cắt còn MAX_IMAGE_HISTORY bản mới nhất.
 * Trả về id asset đã bị cắt: người gọi xóa file sau khi giao dịch commit.
 */
export async function pushImageHistory(
  db: Db,
  sceneId: string,
  assetId: string,
  styleKey: string | null,
  prompt: string | null = null
): Promise<string[]> {
  await db.studioSceneImage.create({ data: { sceneId, assetId, styleKey, prompt } })
  const rows = await db.studioSceneImage.findMany({
    where: { sceneId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, assetId: true },
  })
  const old = rows.slice(MAX_IMAGE_HISTORY)
  if (old.length) await db.studioSceneImage.deleteMany({ where: { id: { in: old.map((r) => r.id) } } })
  return old.map((r) => r.assetId)
}
