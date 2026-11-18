import { describe, expect, it, vi } from "vitest"

import { buildMuseScriptPromptForVideo, type MuseRequestVideo } from "./muse-script-request"
import { buildScriptPrompt } from "./script-prompt"

const DB_TEMPLATE = "T {{content}} {{input_type}} {{style_and_mood}} {{target_duration}} {{aspect_ratio}} {{output_language}} {{selected_characters}} {{selected_setting}}"

const mai = { slug: "mai-slug", name: "Mai", description: "cô gái" }
const beach = { slug: "beach-slug", name: "Beach", description: "bãi biển" }

const video: MuseRequestVideo = {
  userId: "u1",
  idea: "ý tưởng",
  sourceKind: "idea",
  style: "anime",
  targetSeconds: 30,
  aspect: "9:16",
  language: "vi",
  characterIds: ["gone", "c1"],
  settingIds: ["s1"],
}

function makeDb() {
  const findMany = vi.fn().mockResolvedValue([
    { id: "s1", kind: "setting", ...beach },
    { id: "c1", kind: "character", ...mai },
  ])
  const db = {
    studioLibraryItem: { findMany },
    studioScriptPrompt: {
      findMany: vi.fn().mockResolvedValue([
        { key: "muse_script", content: DB_TEMPLATE },
        { key: "philosophy_system", content: "P" },
      ]),
    },
  } as unknown as Parameters<typeof buildMuseScriptPromptForVideo>[0]
  return { db, findMany }
}

describe("buildMuseScriptPromptForVideo", () => {
  it("dựng giống hệt bản New với cùng đầu vào", async () => {
    const { db } = makeDb()
    const p = await buildMuseScriptPromptForVideo(db, video)
    expect(p).toBe(
      buildScriptPrompt(
        { content: video.idea, sourceKind: "idea", style: video.style, targetSeconds: 30, aspect: "9:16", language: "vi", characters: [mai], settings: [beach] },
        DB_TEMPLATE,
      ),
    )
  })

  it("chỉ lấy item của đúng user và bỏ id đã xóa", async () => {
    const { db, findMany } = makeDb()
    const p = await buildMuseScriptPromptForVideo(db, video)
    expect(findMany.mock.calls[0][0].where.userId).toBe("u1")
    expect(p).not.toContain("gone")
    expect(p).toContain("mai-slug")
  })
})
