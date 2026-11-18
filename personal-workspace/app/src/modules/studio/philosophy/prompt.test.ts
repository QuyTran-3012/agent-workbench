import { describe, expect, it } from "vitest"
import { PHILO_SYSTEM_PROMPT, buildPhiloPromptText, buildPhiloScriptMessages, philoMessagesFromPromptText } from "./prompt"

const base = { idea: "Stoicism", sourceKind: "idea" as const, targetSeconds: 45 }

describe("buildPhiloScriptMessages", () => {
  it("prompt luôn bằng tiếng Anh, ngôn ngữ đầu ra mặc định là Vietnamese", () => {
    const [sys, user] = buildPhiloScriptMessages(base, PHILO_SYSTEM_PROMPT)
    expect(sys.content).toContain("scriptwriter")
    expect(user.content).toContain("Output language: Vietnamese.")
    expect(user.content).toContain("Idea: Stoicism")
  })

  it("language en chỉ đổi dòng ngôn ngữ đầu ra", () => {
    const [sys, user] = buildPhiloScriptMessages({ ...base, language: "en" }, PHILO_SYSTEM_PROMPT)
    expect(sys.content).toBe(buildPhiloScriptMessages(base, PHILO_SYSTEM_PROMPT)[0].content)
    expect(user.content).toContain("Output language: English.")
    expect(user.content).toContain("45 seconds")
  })

  it("có tỉ lệ khung hình và phong cách khi được cung cấp", () => {
    const user = buildPhiloScriptMessages({ ...base, aspect: "16:9", styleNote: "ink painting" }, PHILO_SYSTEM_PROMPT)[1].content
    expect(user).toContain("16:9 (landscape)")
    expect(user).toContain("Visual style & mood: ink painting")
    expect(buildPhiloScriptMessages(base, PHILO_SYSTEM_PROMPT)[1].content).toContain("9:16 (vertical)")
  })

  it("kịch bản dán sẵn giữ nguyên lời", () => {
    const en = buildPhiloScriptMessages({ ...base, sourceKind: "script", idea: "Hello world", language: "en" }, PHILO_SYSTEM_PROMPT)[1].content
    expect(en).toContain("KEEP EVERY WORD")
    expect(en).toContain('"""\nHello world\n"""')
  })

  it("buildPhiloPromptText ghép system và user thành một khối", () => {
    const text = buildPhiloPromptText({ ...base, language: "en" }, PHILO_SYSTEM_PROMPT)
    expect(text).toContain("RULES:")
    expect(text).toContain("Idea: Stoicism")
  })

  it("yêu cầu đúng 3 gợi ý nhạc bằng từ khóa, không bịa link", () => {
    const [sys] = buildPhiloScriptMessages(base, PHILO_SYSTEM_PROMPT)
    expect(sys.content).toContain('"music": exactly 3')
    expect(sys.content).toContain("never invent track names or URLs")
  })

  it("yêu cầu visual bám cảm xúc cụ thể của từng câu narration", () => {
    const [sys] = buildPhiloScriptMessages(base, PHILO_SYSTEM_PROMPT)
    expect(sys.content).toContain("amplify the specific emotion of its own narration")
    expect(sys.content).toContain("including any emotional shift within the line")
    expect(sys.content).toContain("concrete details the camera can see")
    expect(sys.content).toContain("If it could accompany several lines with different emotions")
    expect(sys.content).toContain('Write every "visual" in English')
    expect(sys.content).toContain("Always write \"visual\" in English")
  })
})

describe("system prompt tùy chỉnh", () => {
  it("buildPhiloScriptMessages và buildPhiloPromptText dùng system được truyền vào", () => {
    const input = { idea: "x", sourceKind: "idea" as const, targetSeconds: null }
    expect(buildPhiloScriptMessages(input, "MY SYSTEM")[0].content).toBe("MY SYSTEM")
    expect(buildPhiloPromptText(input, "MY SYSTEM")).toContain("MY SYSTEM")
  })
})

describe("philoMessagesFromPromptText", () => {
  it("tách lại đúng role từ bản xem trước", () => {
    const input = { idea: "x", sourceKind: "idea" as const, targetSeconds: null, language: "vi" as const, aspect: "9:16" as const }
    const text = buildPhiloPromptText(input, "SYS")
    expect(philoMessagesFromPromptText(text)).toEqual(buildPhiloScriptMessages(input, "SYS"))
  })
  it("bản sửa tay mất dấu phân cách thành một user message", () => {
    expect(philoMessagesFromPromptText("chỉ một khối")).toEqual([{ role: "user", content: "chỉ một khối" }])
  })
  it("nhiều dấu phân cách: system là khối đầu, user giữ nguyên phần còn lại", () => {
    expect(philoMessagesFromPromptText("SYS\n\n---\n\nA\n\n---\n\nB")).toEqual([
      { role: "system", content: "SYS" },
      { role: "user", content: "A\n\n---\n\nB" },
    ])
  })
  it.each(["\n\n---\n\nUSER", "SYS\n\n---\n\n"])("một phía rỗng thì gửi một user message: %j", (text) => {
    expect(philoMessagesFromPromptText(text)).toEqual([{ role: "user", content: text }])
  })
})
