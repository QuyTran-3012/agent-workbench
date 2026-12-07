import { describe, expect, it } from "vitest"
import { formatRunLog, isStreamJsonLog } from "./run-log-format"

describe("run-log-format", () => {
  it("detects stream-json logs vs plain text logs", () => {
    const streamLog = [
      '{"type":"system","subtype":"init"}',
      '{"type":"assistant","message":{"content":[{"type":"text","text":"Hi"}]}}',
    ].join("\n")
    expect(isStreamJsonLog(streamLog)).toBe(true)

    const truncatedStreamLog = [
      'truncated-head-line-without-brace"}',
      '{"event":"step_update","step_update":{"step_type":"user_input","state":"DONE"}}',
      '{"event":"result","result":{"status":"SUCCESS","usage":{"input_tokens":10,"output_tokens":5}}}',
    ].join("\n")
    expect(isStreamJsonLog(truncatedStreamLog)).toBe(true)

    const plainLog = "Starting server...\nListening on port 3000\nDone."
    expect(isStreamJsonLog(plainLog)).toBe(false)
    expect(isStreamJsonLog("")).toBe(false)
  })

  it("formats Claude stream-json events cleanly and skips noise", () => {
    const log = [
      JSON.stringify({ type: "system", subtype: "hook_started" }),
      JSON.stringify({ type: "rate_limit_event", rate_limit_info: {} }),
      JSON.stringify({
        type: "assistant",
        message: {
          content: [
            { type: "thinking", thinking: "secret thoughts" },
            { type: "text", text: "  Tôi sẽ kiểm tra file cấu hình.  \n" },
            { type: "tool_use", name: "Read", input: { file_path: "src/app.ts" } },
          ],
        },
      }),
      JSON.stringify({
        type: "user",
        message: {
          content: [
            { type: "tool_result", is_error: false, content: "line 1 ok\nline 2" },
          ],
        },
      }),
      JSON.stringify({
        type: "assistant",
        message: {
          content: [
            { type: "tool_use", name: "Edit", input: { file_path: "src/app.ts" } },
            { type: "tool_use", name: "Bash", input: { command: "npm run typecheck" } },
          ],
        },
      }),
      JSON.stringify({
        type: "user",
        message: {
          content: [
            { type: "tool_result", is_error: true, content: "TS2322: Type error\nat line 10" },
          ],
        },
      }),
      JSON.stringify({
        type: "result",
        subtype: "success",
        is_error: false,
        total_cost_usd: 0.125,
        usage: {
          input_tokens: 10,
          cache_read_input_tokens: 90,
          cache_creation_input_tokens: 20,
          output_tokens: 50,
        },
      }),
    ].join("\n")

    const entries = formatRunLog(log)
    expect(entries).toEqual([
      { kind: "text", text: "Tôi sẽ kiểm tra file cấu hình." },
      { kind: "tool", text: "Đọc src/app.ts" },
      { kind: "tool_result", text: "ok: line 1 ok" },
      { kind: "tool", text: "Sửa src/app.ts" },
      { kind: "tool", text: "Chạy npm run typecheck" },
      { kind: "error", text: "error: TS2322: Type error" },
      { kind: "result", text: "Kết quả (ok): 120 in / 50 out / 90 cached · $0.1250" },
    ])
  })

  it("formats Agy stream-json events, buffering text_delta until DONE", () => {
    const log = [
      JSON.stringify({ event: "init", conversation_id: "c1" }),
      JSON.stringify({
        event: "step_update",
        step_update: { step_index: 0, state: "DONE", step_type: "user_input" },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 1,
          state: "ACTIVE",
          step_type: "agent_response",
          text_delta: "Đang kiểm ",
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 1,
          state: "DONE",
          step_type: "agent_response",
          text_delta: "tra code.\n",
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 2,
          state: "ACTIVE",
          step_type: "tool",
          tool_name: "read_file",
          tool_info: { parameters: { Path: "src/index.ts" } },
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 2,
          state: "DONE",
          step_type: "tool",
          tool_name: "read_file",
          tool_info: {
            parameters: { Path: "src/index.ts" },
            output: "42 lines, 900 bytes",
          },
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 3,
          state: "ACTIVE",
          step_type: "tool",
          tool_name: "write_file",
          tool_info: { parameters: { Path: "src/out.ts" } },
        },
      }),
      JSON.stringify({
        event: "step_update",
        step_update: {
          step_index: 3,
          state: "DONE",
          step_type: "tool",
          tool_name: "write_file",
          tool_info: {
            parameters: { Path: "src/out.ts" },
            error: "Permission denied",
          },
        },
      }),
      JSON.stringify({
        event: "result",
        result: {
          status: "SUCCESS",
          usage: { input_tokens: 1000, output_tokens: 250, cache_read_tokens: 500 },
        },
      }),
    ].join("\n")

    const entries = formatRunLog(log)
    expect(entries).toEqual([
      { kind: "text", text: "Đang kiểm tra code." },
      { kind: "tool", text: "Đọc src/index.ts" },
      { kind: "tool_result", text: "ok: 42 lines, 900 bytes" },
      { kind: "tool", text: "Sửa src/out.ts" },
      { kind: "error", text: "error: Permission denied" },
      { kind: "result", text: "Kết quả (ok): 1,000 in / 250 out / 500 cached" },
    ])
  })

  it("formats Codex JSONL events cleanly", () => {
    const log = [
      JSON.stringify({ type: "thread.started", thread_id: "t1" }),
      JSON.stringify({ type: "turn.started" }),
      JSON.stringify({
        type: "item.completed",
        item: { id: "i0", type: "agent_message", text: "  Đang chạy test  " },
      }),
      JSON.stringify({
        type: "item.started",
        item: { id: "i1", type: "command_execution", command: "npm test" },
      }),
      JSON.stringify({
        type: "item.completed",
        item: {
          id: "i1",
          type: "command_execution",
          command: "npm test",
          exit_code: 1,
          aggregated_output: "FAIL src/a.test.ts\ndetails",
        },
      }),
      JSON.stringify({
        type: "item.completed",
        item: {
          id: "i2",
          type: "file_change",
          changes: [{ path: "src/fix.ts", kind: "update" }],
        },
      }),
      JSON.stringify({
        type: "turn.completed",
        usage: { input_tokens: 2000, cached_input_tokens: 1500, output_tokens: 120 },
      }),
    ].join("\n")

    const entries = formatRunLog(log)
    expect(entries).toEqual([
      { kind: "text", text: "Đang chạy test" },
      { kind: "tool", text: "Chạy npm test" },
      { kind: "error", text: "error (exit 1): FAIL src/a.test.ts" },
      { kind: "tool", text: "Sửa src/fix.ts" },
      { kind: "result", text: "Kết quả (ok): 2,000 in / 120 out / 1,500 cached" },
    ])
  })

  it("falls back to raw line for unknown JSON shapes or non-JSON text and never throws", () => {
    const log = [
      "plain text line",
      "{not valid json",
      JSON.stringify({ custom: "event", value: 123 }),
      JSON.stringify({ type: "assistant", message: null }),
      JSON.stringify([1, 2, 3]),
    ].join("\n")

    expect(() => formatRunLog(log)).not.toThrow()
    expect(formatRunLog(log)).toEqual([
      { kind: "raw", text: "plain text line" },
      { kind: "raw", text: "{not valid json" },
      { kind: "raw", text: '{"custom":"event","value":123}' },
      { kind: "raw", text: '{"type":"assistant","message":null}' },
      { kind: "raw", text: "[1,2,3]" },
    ])

    expect(() => formatRunLog(null as unknown as string)).not.toThrow()
    expect(formatRunLog("")).toEqual([])
  })
})
