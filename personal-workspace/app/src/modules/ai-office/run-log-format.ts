export type RunLogKind = "text" | "tool" | "tool_result" | "error" | "result" | "raw"

export interface RunLogEntry {
  kind: RunLogKind
  text: string
}

const EDIT_TOOL_NAMES = new Set([
  "Edit",
  "MultiEdit",
  "Write",
  "NotebookEdit",
  "write_file",
  "write_to_file",
  "edit_file",
  "replace_file_content",
  "multi_replace_file_content",
  "sed_file",
  "notebook_edit",
])

const READ_TOOL_NAMES = new Set(["Read", "read_file", "view_file"])

const CMD_TOOL_NAMES = new Set(["Bash", "run_command"])

const NOISE_TYPES = new Set([
  "system",
  "rate_limit_event",
  "ping",
  "message_start",
  "message_stop",
  "message_delta",
  "content_block_stop",
  "thread.started",
  "turn.started",
  "thinking",
])

function cleanOneLine(value: unknown, maxLen = 240): string {
  if (typeof value !== "string") return ""
  const single = value.replace(/\s+/g, " ").trim()
  if (single.length <= maxLen) return single
  return `${single.slice(0, maxLen - 3)}...`
}

function firstNonEmptyLine(value: unknown, maxLen = 240): string {
  if (typeof value === "string") {
    for (const line of value.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (trimmed) {
        return trimmed.length <= maxLen ? trimmed : `${trimmed.slice(0, maxLen - 3)}...`
      }
    }
    return ""
  }
  if (Array.isArray(value)) {
    for (const part of value) {
      if (part && typeof part === "object") {
        const text = (part as Record<string, unknown>).text
        const found = firstNonEmptyLine(text, maxLen)
        if (found) return found
      } else if (typeof part === "string") {
        const found = firstNonEmptyLine(part, maxLen)
        if (found) return found
      }
    }
  }
  return ""
}

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0
}

function pickStringField(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = obj[key]
    if (typeof val === "string" && val.trim()) {
      return val.trim()
    }
  }
  return ""
}

function formatToolUse(name: unknown, rawInput: unknown): string {
  const toolName = typeof name === "string" && name.trim() ? name.trim() : "tool"
  const input =
    rawInput && typeof rawInput === "object" && !Array.isArray(rawInput)
      ? (rawInput as Record<string, unknown>)
      : {}

  if (EDIT_TOOL_NAMES.has(toolName)) {
    const target = pickStringField(input, [
      "file_path",
      "path",
      "Path",
      "TargetFile",
      "target_file",
      "notebook_path",
    ])
    return target ? `Sửa ${cleanOneLine(target)}` : "Sửa"
  }

  if (READ_TOOL_NAMES.has(toolName)) {
    const target = pickStringField(input, ["file_path", "path", "Path", "AbsolutePath"])
    return target ? `Đọc ${cleanOneLine(target)}` : "Đọc"
  }

  if (CMD_TOOL_NAMES.has(toolName)) {
    const cmd = pickStringField(input, ["command", "CommandLine", "cmd"])
    return cmd ? `Chạy ${cleanOneLine(cmd)}` : "Chạy"
  }

  const arg = pickStringField(input, [
    "file_path",
    "path",
    "Path",
    "DirectoryPath",
    "SearchDirectory",
    "pattern",
    "Pattern",
    "Query",
    "query",
    "skill",
    "url",
    "command",
  ])
  return arg ? `${toolName} ${cleanOneLine(arg)}` : toolName
}

function formatResultLine(params: {
  ok: boolean
  inputTokens: number
  outputTokens: number
  cachedTokens: number
  costUsd?: number | null
}): string {
  const statusLabel = params.ok ? "ok" : "lỗi"
  const parts = [
    `${params.inputTokens.toLocaleString("en-US")} in`,
    `${params.outputTokens.toLocaleString("en-US")} out`,
  ]
  if (params.cachedTokens > 0) {
    parts.push(`${params.cachedTokens.toLocaleString("en-US")} cached`)
  }
  const tokenText = parts.join(" / ")
  const costText =
    typeof params.costUsd === "number" && Number.isFinite(params.costUsd)
      ? ` · $${params.costUsd.toFixed(4)}`
      : ""
  return `Kết quả (${statusLabel}): ${tokenText}${costText}`
}

function formatToolResultEntry(isError: boolean, rawOutput: unknown, exitCode?: unknown): RunLogEntry {
  const firstLine = firstNonEmptyLine(rawOutput)
  const failed = isError || (typeof exitCode === "number" && Number.isFinite(exitCode) && exitCode !== 0)
  if (failed) {
    const prefix =
      typeof exitCode === "number" && Number.isFinite(exitCode) && exitCode !== 0
        ? `error (exit ${exitCode})`
        : "error"
    return {
      kind: "error",
      text: firstLine ? `${prefix}: ${firstLine}` : prefix,
    }
  }
  return {
    kind: "tool_result",
    text: firstLine ? `ok: ${firstLine}` : "ok",
  }
}

/**
 * Returns true when `text` looks like stream-json (NDJSON of JSON objects),
 * tolerating a truncated first/last line from tail-capped log reads.
 */
export function isStreamJsonLog(text: string): boolean {
  if (typeof text !== "string" || !text.trim()) return false
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
  if (lines.length === 0) return false

  const sample = lines.slice(0, 20)
  let jsonObjects = 0
  for (const line of sample) {
    if (!line.startsWith("{")) continue
    try {
      const parsed = JSON.parse(line)
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        jsonObjects++
      }
    } catch {
      // ignore truncated/non-JSON line
    }
  }

  if (sample.length === 1) return jsonObjects === 1
  return jsonObjects > 0 && jsonObjects / sample.length >= 0.5
}

/**
 * Parse stream-json stdout logs (claude / agy / codex) into compact readable entries.
 * Never throws on any input; unknown shapes fall back to `{ kind: "raw", text }`.
 */
export function formatRunLog(text: string): RunLogEntry[] {
  if (typeof text !== "string" || !text) return []

  const entries: RunLogEntry[] = []
  let agyTextBuffer = ""
  const agySeenTools = new Set<number>()
  const codexStartedTools = new Set<string>()

  const flushAgyText = () => {
    const trimmed = agyTextBuffer.trim()
    agyTextBuffer = ""
    if (trimmed) {
      entries.push({ kind: "text", text: trimmed })
    }
  }

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue

    let ev: Record<string, unknown> | null = null
    if (line.startsWith("{")) {
      try {
        const parsed = JSON.parse(line)
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          ev = parsed as Record<string, unknown>
        }
      } catch {
        // fallback to raw line below
      }
    }

    if (!ev) {
      flushAgyText()
      entries.push({ kind: "raw", text: line })
      continue
    }

    try {
      const evType = typeof ev.type === "string" ? ev.type : null
      const evEvent = typeof ev.event === "string" ? ev.event : null

      // 1. Common noise types
      if (evType && NOISE_TYPES.has(evType)) {
        continue
      }
      if (evEvent === "init") {
        continue
      }

      // 2. Claude stream-json
      if (evType === "content_block_start") {
        const block = ev.content_block
        if (block && typeof block === "object" && (block as Record<string, unknown>).type === "tool_use") {
          flushAgyText()
          const b = block as Record<string, unknown>
          entries.push({ kind: "tool", text: formatToolUse(b.name, b.input) })
        }
        continue
      }

      if (evType === "content_block_delta") {
        const delta = ev.delta
        if (delta && typeof delta === "object" && (delta as Record<string, unknown>).type === "text_delta") {
          const chunk = (delta as Record<string, unknown>).text
          if (typeof chunk === "string" && chunk.trim()) {
            entries.push({ kind: "text", text: chunk.trim() })
          }
        }
        continue
      }

      if (evType === "assistant" && ev.message && typeof ev.message === "object") {
        flushAgyText()
        const content = (ev.message as Record<string, unknown>).content
        if (Array.isArray(content)) {
          for (const block of content) {
            if (!block || typeof block !== "object") continue
            const b = block as Record<string, unknown>
            if (b.type === "thinking") continue
            if (b.type === "text" && typeof b.text === "string") {
              const trimmed = b.text.trim()
              if (trimmed) entries.push({ kind: "text", text: trimmed })
            } else if (b.type === "tool_use") {
              entries.push({ kind: "tool", text: formatToolUse(b.name, b.input) })
            }
          }
          continue
        }
      }

      if (evType === "user" && ev.message && typeof ev.message === "object") {
        flushAgyText()
        const content = (ev.message as Record<string, unknown>).content
        if (Array.isArray(content)) {
          for (const block of content) {
            if (!block || typeof block !== "object") continue
            const b = block as Record<string, unknown>
            if (b.type === "tool_result") {
              entries.push(formatToolResultEntry(Boolean(b.is_error), b.content))
            }
          }
          continue
        }
      }

      if (evType === "result") {
        flushAgyText()
        const u = (ev.usage && typeof ev.usage === "object" ? ev.usage : {}) as Record<string, unknown>
        const cached = num(u.cache_read_input_tokens)
        const inputTokens = num(u.input_tokens) + cached + num(u.cache_creation_input_tokens)
        const outputTokens = num(u.output_tokens)
        const isErr = Boolean(ev.is_error) || ev.subtype === "error" || ev.status === "error"
        entries.push({
          kind: isErr ? "error" : "result",
          text: formatResultLine({
            ok: !isErr,
            inputTokens,
            outputTokens,
            cachedTokens: cached,
            costUsd: typeof ev.total_cost_usd === "number" ? ev.total_cost_usd : null,
          }),
        })
        continue
      }

      // 3. Agy stream-json
      if (evEvent === "step_update" && ev.step_update && typeof ev.step_update === "object") {
        const su = ev.step_update as Record<string, unknown>
        const stepType = typeof su.step_type === "string" ? su.step_type : ""
        const state = typeof su.state === "string" ? su.state : ""
        const stepIndex = typeof su.step_index === "number" ? su.step_index : -1

        if (stepType === "user_input" || stepType === "system_message") {
          continue
        }

        if (stepType === "agent_response") {
          if (typeof su.text_delta === "string") {
            agyTextBuffer += su.text_delta
          }
          if (state === "DONE") {
            flushAgyText()
          }
          continue
        }

        if (stepType === "tool") {
          flushAgyText()
          const toolInfo = (su.tool_info && typeof su.tool_info === "object"
            ? su.tool_info
            : {}) as Record<string, unknown>
          const toolName =
            typeof su.tool_name === "string"
              ? su.tool_name
              : typeof toolInfo.name === "string"
                ? toolInfo.name
                : "tool"

          if (state === "ACTIVE") {
            if (stepIndex >= 0) agySeenTools.add(stepIndex)
            entries.push({
              kind: "tool",
              text: formatToolUse(toolName, toolInfo.parameters),
            })
            continue
          }

          if (state === "DONE") {
            if (stepIndex < 0 || !agySeenTools.has(stepIndex)) {
              entries.push({
                kind: "tool",
                text: formatToolUse(toolName, toolInfo.parameters),
              })
            }
            const errText = toolInfo.error ?? su.error
            if (errText) {
              entries.push(formatToolResultEntry(true, errText))
            } else {
              entries.push(formatToolResultEntry(false, toolInfo.output))
            }
            continue
          }
        }
      }

      if (evEvent === "result" && ev.result && typeof ev.result === "object") {
        flushAgyText()
        const r = ev.result as Record<string, unknown>
        const u = (r.usage && typeof r.usage === "object" ? r.usage : {}) as Record<string, unknown>
        const status = typeof r.status === "string" ? r.status.toUpperCase() : "SUCCESS"
        const ok = status === "SUCCESS"
        entries.push({
          kind: ok ? "result" : "error",
          text: formatResultLine({
            ok,
            inputTokens: num(u.input_tokens),
            outputTokens: num(u.output_tokens),
            cachedTokens: num(u.cache_read_tokens),
          }),
        })
        continue
      }

      // 4. Codex JSONL
      if (evType === "item.started" && ev.item && typeof ev.item === "object") {
        flushAgyText()
        const item = ev.item as Record<string, unknown>
        if (item.type === "reasoning") continue
        if (item.type === "command_execution") {
          const itemId = typeof item.id === "string" ? item.id : null
          if (itemId) codexStartedTools.add(itemId)
          entries.push({
            kind: "tool",
            text: formatToolUse("Bash", { command: item.command }),
          })
          continue
        }
      }

      if (evType === "item.completed" && ev.item && typeof ev.item === "object") {
        flushAgyText()
        const item = ev.item as Record<string, unknown>
        if (item.type === "reasoning") continue
        if (item.type === "agent_message" && typeof item.text === "string") {
          const trimmed = item.text.trim()
          if (trimmed) entries.push({ kind: "text", text: trimmed })
          continue
        }
        if (item.type === "command_execution") {
          const itemId = typeof item.id === "string" ? item.id : null
          if ((!itemId || !codexStartedTools.has(itemId)) && typeof item.command === "string") {
            entries.push({
              kind: "tool",
              text: formatToolUse("Bash", { command: item.command }),
            })
          }
          entries.push(formatToolResultEntry(false, item.aggregated_output, item.exit_code))
          continue
        }
        if (item.type === "file_change" && Array.isArray(item.changes)) {
          for (const ch of item.changes) {
            if (!ch || typeof ch !== "object") continue
            const c = ch as Record<string, unknown>
            if (typeof c.path === "string" && c.path.trim()) {
              const verb = c.kind === "read" ? "Đọc" : "Sửa"
              entries.push({ kind: "tool", text: `${verb} ${cleanOneLine(c.path)}` })
            }
          }
          continue
        }
        if (item.type === "file_edit") {
          const verb = item.action === "read" ? "Đọc" : "Sửa"
          const target = typeof item.path === "string" ? cleanOneLine(item.path) : ""
          entries.push({ kind: "tool", text: target ? `${verb} ${target}` : verb })
          continue
        }
      }

      if (evType === "item.file_edit") {
        flushAgyText()
        const verb = ev.action === "read" ? "Đọc" : "Sửa"
        const target = typeof ev.path === "string" ? cleanOneLine(ev.path) : ""
        entries.push({ kind: "tool", text: target ? `${verb} ${target}` : verb })
        continue
      }

      if (evType === "item.command_execution") {
        flushAgyText()
        if (typeof ev.command === "string" && ev.command.trim()) {
          entries.push({ kind: "tool", text: `Chạy ${cleanOneLine(ev.command)}` })
        }
        if (ev.exit_code !== undefined || ev.aggregated_output !== undefined) {
          entries.push(formatToolResultEntry(false, ev.aggregated_output, ev.exit_code))
        }
        continue
      }

      if (evType === "agent_message" && typeof ev.delta === "string") {
        flushAgyText()
        const trimmed = ev.delta.trim()
        if (trimmed) entries.push({ kind: "text", text: trimmed })
        continue
      }

      if (evType === "turn.completed") {
        flushAgyText()
        const u = (ev.usage && typeof ev.usage === "object" ? ev.usage : {}) as Record<string, unknown>
        entries.push({
          kind: "result",
          text: formatResultLine({
            ok: true,
            inputTokens: num(u.input_tokens),
            outputTokens: num(u.output_tokens),
            cachedTokens: num(u.cached_input_tokens),
          }),
        })
        continue
      }

      if (evType === "turn.failed" || evType === "error") {
        flushAgyText()
        const errObj =
          ev.error && typeof ev.error === "object" ? (ev.error as Record<string, unknown>) : {}
        const msg = firstNonEmptyLine(ev.message ?? errObj.message) || "error"
        entries.push({ kind: "error", text: msg })
        continue
      }

      // Unknown JSON line shape: fall back to raw line
      flushAgyText()
      entries.push({ kind: "raw", text: line })
    } catch {
      flushAgyText()
      entries.push({ kind: "raw", text: line })
    }
  }

  flushAgyText()
  return entries
}
