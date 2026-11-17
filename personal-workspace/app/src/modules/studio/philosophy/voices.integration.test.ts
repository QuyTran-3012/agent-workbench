import { randomUUID } from "node:crypto"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { getVoicePreference, syncVoices } from "./voices"

const enabled = Boolean(process.env.DATABASE_URL_TEST)
const prefix = `voices-${randomUUID()}`

const fakeFetch = (n: number) =>
  (async () =>
    new Response(
      JSON.stringify(
        Array.from({ length: n }, (_, i) => ({
          id: `${prefix}-${i}`,
          name: `Giọng ${i}`,
          gender: i % 2 ? "female" : "male",
        }))
      )
    )) as unknown as typeof fetch

describe.skipIf(!enabled)("voices (isolated test database)", () => {
  afterEach(async () => {
    await prisma.studioVoice.deleteMany({ where: { id: { startsWith: prefix } } })
    await prisma.user.deleteMany({ where: { email: { startsWith: prefix } } })
  })
  afterAll(() => prisma.$disconnect())

  it("syncs 25 voices and keeps ones that vanished", async () => {
    expect((await syncVoices(prisma, fakeFetch(25))).count).toBe(25)
    await syncVoices(prisma, fakeFetch(24))
    expect(await prisma.studioVoice.count({ where: { id: { startsWith: prefix } } })).toBe(25)
  })

  it("defaults a new user to Thiện Minh and Mỹ Duyên favorites", async () => {
    const user = await prisma.user.create({
      data: { id: randomUUID(), email: `${prefix}@example.test`, name: "U" },
    })
    await prisma.studioVoice.createMany({
      data: [
        { id: `${prefix}-a`, name: "Thiện Minh", gender: "male" },
        { id: `${prefix}-b`, name: "Mỹ Duyên", gender: "female" },
      ],
    })
    const pref = await getVoicePreference(prisma, user.id)
    expect(pref.defaultVoiceId).toBe(`${prefix}-a`)
    expect(pref.favorites).toContainEqual({ voiceId: `${prefix}-b`, speed: 0.95 })
  })
})
