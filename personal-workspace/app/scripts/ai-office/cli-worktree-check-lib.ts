// Pure helpers for cli-worktree-check.ts (kept apart so they can be unit-tested without spawning CLIs).

export type CheckCli = "claude" | "agy" | "codex"

/** Fields the agent writes to cli-check/<cli>.txt, one KEY=value per line. */
export function parseReport(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim())
    if (m) out[m[1]] = m[2].trim()
  }
  return out
}

function* jsonLines(stdout: string): Generator<Record<string, unknown>> {
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.startsWith("{")) continue
    try {
      yield JSON.parse(line) as Record<string, unknown>
    } catch {
      // truncated or non-JSON line
    }
  }
}

/** Distinct event shapes seen in the stream ("type", "type/item.type" or "event"), to read what each CLI emits. */
export function eventKinds(stdout: string): string[] {
  const kinds = new Set<string>()
  for (const ev of jsonLines(stdout)) {
    const item = ev.item as Record<string, unknown> | undefined
    const base = String(ev.type ?? ev.event ?? "?")
    kinds.add(item?.type ? `${base}/${String(item.type)}` : base)
  }
  return [...kinds].sort()
}

const SUBAGENT_TEXT = /spawn_agent|sub_?agent|collab_|"name":"(Task|Agent)"/i

/**
 * Evidence that the CLI started a subagent, from its own stream (not from what the agent claims).
 * claude: a tool_use named Task/Agent, or messages carrying parent_tool_use_id. codex/agy: event formats
 * are not documented, so this falls back to a text match; read eventKinds when it says no.
 */
export function detectSubagent(cli: CheckCli, stdout: string): { used: boolean; evidence: string } {
  if (cli === "claude") {
    for (const ev of jsonLines(stdout)) {
      if (typeof ev.parent_tool_use_id === "string" && ev.parent_tool_use_id) {
        return { used: true, evidence: "message with parent_tool_use_id" }
      }
      const content = ((ev.message as Record<string, unknown> | undefined)?.content ?? []) as unknown[]
      for (const c of Array.isArray(content) ? content : []) {
        const block = c as Record<string, unknown>
        if (block.type === "tool_use" && (block.name === "Task" || block.name === "Agent")) {
          return { used: true, evidence: `tool_use ${String(block.name)}` }
        }
      }
    }
    return { used: false, evidence: "no Task/Agent tool_use in stream" }
  }
  const m = SUBAGENT_TEXT.exec(stdout)
  return m ? { used: true, evidence: `stream text "${m[0]}"` } : { used: false, evidence: "no subagent marker in stream" }
}

/** Porcelain lines that appeared or changed between two `git status --porcelain` snapshots. */
export function statusDiff(before: string, after: string): string[] {
  const a = new Set(before.split(/\r?\n/).filter(Boolean))
  return after.split(/\r?\n/).filter((l) => l && !a.has(l))
}
