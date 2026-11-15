import { randomUUID } from "node:crypto"
import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { MAX_IMAGE_HISTORY, pushImageHistory } from "./image-history"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const email = `img-hist-${randomUUID()}@example.test`

describe.skipIf(!enabled)("pushImageHistory (isolated test database)", () => {
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } })
  })

  it("keeps the newest 5 and returns the pruned asset ids", async () => {
    const user = await prisma.user.create({ data: { id: randomUUID(), name: "t", email, emailVerified: true } })
    const video = await prisma.studioVideo.create({
      data: {
        userId: user.id, index: 1, name: "v", pipeline: "philosophy", idea: "i", style: "",
        aspect: "9:16", language: "vi", status: "awaiting_review",
      },
    })
    const scene = await prisma.studioScene.create({
      data: { videoId: video.id, position: 0, action: "", characterIds: [], dialogue: [] },
    })
    const pruned: string[] = []
    for (let i = 0; i < MAX_IMAGE_HISTORY + 2; i++) {
      pruned.push(...(await pushImageHistory(prisma, scene.id, `asset${i}`, "")))
    }
    expect(pruned).toEqual(["asset0", "asset1"])
    const left = await prisma.studioSceneImage.findMany({ where: { sceneId: scene.id } })
    expect(left.map((r) => r.assetId).sort()).toEqual(["asset2", "asset3", "asset4", "asset5", "asset6"])
  })
})
