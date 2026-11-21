import { describe, expect, it } from "vitest"
import { detectSubagent, eventKinds, parseReport, statusDiff } from "./cli-worktree-check-lib"

describe("cli-worktree-check helpers", () => {
  it("parses KEY=value report lines", () => {
    expect(parseReport("CWD=C:/wt\r\nSUBAGENT_USED=yes\nnoise\n")).toEqual({ CWD: "C:/wt", SUBAGENT_USED: "yes" })
  })

  it("detects a claude Task tool_use and parent_tool_use_id", () => {
    const tool = JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", name: "Task" }] } })
    expect(detectSubagent("claude", tool).used).toBe(true)
    expect(detectSubagent("claude", JSON.stringify({ type: "user", parent_tool_use_id: "t1" })).used).toBe(true)
    expect(detectSubagent("claude", JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", name: "Bash" }] } })).used).toBe(false)
  })

  it("falls back to text markers for codex/agy", () => {
    expect(detectSubagent("codex", '{"type":"item.started","item":{"type":"collab_tool_call"}}').used).toBe(true)
    expect(detectSubagent("agy", '{"event":"result"}').used).toBe(false)
  })

  it("lists event kinds and status diffs", () => {
    expect(eventKinds('{"type":"item.completed","item":{"type":"command_execution"}}\n{"event":"result"}')).toEqual(["item.completed/command_execution", "result"])
    expect(statusDiff(" M a\n?? b", " M a\n?? b\n?? c")).toEqual(["?? c"])
  })
})
