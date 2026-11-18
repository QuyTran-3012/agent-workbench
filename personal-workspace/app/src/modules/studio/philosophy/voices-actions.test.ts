import { beforeEach, describe, expect, it, vi } from "vitest"
const mocks = vi.hoisted(() => ({ user: vi.fn(), upsert: vi.fn(), setVoice: vi.fn(), setEngine: vi.fn() }))
vi.mock("../access", () => ({ getStudioUser: mocks.user }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/server/db", () => ({ prisma: { studioVoicePreference: { upsert: mocks.upsert } } }))
vi.mock("@/server/session", () => ({ getSessionUser: vi.fn() }))
vi.mock("./voices", async (original) => ({ ...await original<typeof import("./voices")>(), setVoiceEnabled: mocks.setVoice, setVoiceEngineEnabled: mocks.setEngine }))
import { saveVoicePreferenceAction, setVoiceEnabledAction, setVoiceEngineEnabledAction } from "./voices-actions"

describe("voice visibility actions", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.user.mockResolvedValue({ id: "owner" }); mocks.setVoice.mockResolvedValue(true) })
  it("uses the authenticated owner for both toggle levels", async () => {
    expect(await setVoiceEnabledAction("v", true)).toEqual({ ok: true })
    expect(mocks.setVoice).toHaveBeenCalledWith(expect.anything(), "owner", "v", true)
    expect(await setVoiceEngineEnabledAction("elevenlabs", false)).toEqual({ ok: true })
    expect(mocks.setEngine).toHaveBeenCalledWith(expect.anything(), "owner", "elevenlabs", false)
  })
  it("rejects invalid engines and unsigned requests", async () => {
    expect(await setVoiceEngineEnabledAction("other" as never, true)).toEqual({ ok: false, code: "INVALID" })
    mocks.user.mockResolvedValue(null)
    expect(await setVoiceEnabledAction("v", true)).toEqual({ ok: false, code: "FORBIDDEN" })
    expect(mocks.setVoice).not.toHaveBeenCalled()
  })
  it("saving favorites/default does not overwrite independently saved toggles", async () => {
    expect(await saveVoicePreferenceAction({ defaultVoiceId: null, defaultSpeed: 1, favorites: [], enabledVoiceIds: [], enabledVoiceEngines: [] })).toEqual({ ok: true })
    const data = mocks.upsert.mock.calls[0][0]
    expect(data.update).not.toHaveProperty("enabledVoiceIds")
    expect(data.update).not.toHaveProperty("enabledVoiceEngines")
  })
})
