import { randomUUID } from "node:crypto"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { getVoicePreference, listVoices, setVoiceEnabled, setVoiceEngineEnabled, syncElevenVoices, syncVoices } from "./voices"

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

  it("only lists voices enabled by this user and keeps concurrent toggles", async () => {
    const user = await prisma.user.create({ data: { id: randomUUID(), email: `${prefix}-enabled@example.test`, name: "U" } })
    const other = await prisma.user.create({ data: { id: randomUUID(), email: `${prefix}-other@example.test`, name: "U" } })
    const cit = `${prefix}-cit`
    const eleven = `${prefix}-eleven`
    await prisma.studioVoice.createMany({ data: [
      { id: cit, name: "CIT toggle", gender: "male", engine: "vieneu" },
      { id: eleven, name: "Eleven toggle", gender: "female", engine: "elevenlabs" },
    ] })
    expect(await listVoices(user.id, prisma)).toEqual([])
    await Promise.all([setVoiceEnabled(prisma, user.id, cit, true), setVoiceEnabled(prisma, user.id, eleven, true)])
    expect((await listVoices(user.id, prisma)).map((v) => v.id).sort()).toEqual([cit, eleven].sort())
    expect(await listVoices(other.id, prisma)).toEqual([])
    await setVoiceEngineEnabled(prisma, user.id, "vieneu", false)
    expect((await listVoices(user.id, prisma)).map((v) => v.id)).toEqual([eleven])
    await setVoiceEngineEnabled(prisma, user.id, "elevenlabs", false)
    expect(await listVoices(user.id, prisma)).toEqual([])
    await setVoiceEngineEnabled(prisma, user.id, "vieneu", true)
    expect((await listVoices(user.id, prisma)).map((v) => v.id)).toEqual([cit])
    await setVoiceEngineEnabled(prisma, user.id, "elevenlabs", true)
    await prisma.studioVoicePreference.update({ where: { userId: user.id }, data: { defaultVoiceId: cit, defaultSpeed: 0.95, favorites: [{ voiceId: cit, speed: 0.95 }] } })
    await setVoiceEnabled(prisma, user.id, cit, false)
    expect((await listVoices(user.id, prisma)).map((v) => v.id)).toEqual([eleven])
    expect(await getVoicePreference(prisma, user.id)).toMatchObject({ defaultVoiceId: null, defaultSpeed: 0.95, favorites: [{ voiceId: cit, speed: 0.95 }], enabledVoiceIds: [eleven] })
    expect((await listVoices(undefined, prisma)).map((v) => v.id)).toEqual(expect.arrayContaining([cit, eleven]))
    expect(await setVoiceEnabled(prisma, user.id, "missing-voice", true)).toBe(false)
  })

  it("syncs 25 voices and keeps ones that vanished", async () => {
    expect((await syncVoices(prisma, fakeFetch(25))).count).toBe(25)
    await syncVoices(prisma, fakeFetch(24))
    expect(await prisma.studioVoice.count({ where: { id: { startsWith: prefix } } })).toBe(25)
  })

  it("removes ElevenLabs voices that are outside the collection", async () => {
    const user = await prisma.user.create({ data: { id: randomUUID(), email: `${prefix}-favorite@example.test`, name: "U" } })
    const favoriteId = `${prefix}-favorite`
    const citId = `${prefix}-cit`
    await prisma.studioVoice.create({ data: { id: favoriteId, name: "Favorite", gender: "female", engine: "elevenlabs", language: "en" } })
    await prisma.studioVoice.create({ data: { id: citId, name: "CIT", gender: "male" } })
    await prisma.studioVoicePreference.create({
      data: { userId: user.id, favorites: [{ voiceId: favoriteId, speed: 1 }, { voiceId: citId, speed: 1 }], enabledVoiceIds: [favoriteId, citId], defaultVoiceId: citId },
    })
    const fetchImpl = (async (url: string) => {
      if (url.endsWith("/voices/collections")) return new Response(JSON.stringify({ collections: [{ collection_id: `${prefix}-collection`, title: "Youtube" }] }))
      return new Response(JSON.stringify({ voices: [{
        voice_id: `${prefix}-new`, name: "New voice", labels: { language: "en", gender: "male" }, description: null, preview_url: null,
      }], has_more: false, next_page_token: null }))
    }) as unknown as typeof fetch

    await syncElevenVoices(prisma, fetchImpl)
    expect(await prisma.studioVoice.findUnique({ where: { id: favoriteId } })).toBeNull()
    expect(await prisma.studioVoicePreference.findUnique({ where: { userId: user.id } })).toMatchObject({ favorites: [{ voiceId: citId, speed: 1 }], enabledVoiceIds: [citId], defaultVoiceId: citId })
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
    await setVoiceEnabled(prisma, user.id, `${prefix}-a`, true)
    expect(await getVoicePreference(prisma, user.id)).toMatchObject({ defaultVoiceId: pref.defaultVoiceId, defaultSpeed: pref.defaultSpeed, favorites: pref.favorites })
  })
})
