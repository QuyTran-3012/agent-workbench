import type { ValidCli } from "../roles"

/** Token/cost counters for one CLI run. inputTokens counts all input incl. cached; cost only when the CLI reports it (claude). */
export interface CliUsage {
  inputTokens: number
  outputTokens: number
  cachedTokens: number
  costUsd: number | null
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0)

function* jsonLines(stdout: string): Generator<Record<string, unknown>> {
  for (const line of stdout.split("\n")) {
    if (!line.startsWith("{")) continue
    try {
      yield JSON.parse(line) as Record<string, unknown>
    } catch {
      // truncated or non-JSON line
    }
  }
}

/** Formats verified live 2026-11-20 (claude 2.1.319, codex 0.167.0, agy 1.5.9). Returns null when the CLI printed no usage. */
export function parseCliUsage(cli: ValidCli, stdout: string): CliUsage | null {
  let usage = null as CliUsage | null
  for (const ev of jsonLines(stdout)) {
    if (cli === "claude" && ev.type === "result") {
      const u = (ev.usage ?? {}) as Record<string, unknown>
      const cached = num(u.cache_read_input_tokens)
      usage = {
        inputTokens: num(u.input_tokens) + cached + num(u.cache_creation_input_tokens),
        outputTokens: num(u.output_tokens),
        cachedTokens: cached,
        costUsd: typeof ev.total_cost_usd === "number" ? ev.total_cost_usd : null,
      }
    } else if (cli === "codex" && ev.type === "turn.completed") {
      const u = (ev.usage ?? {}) as Record<string, unknown>
      usage = {
        inputTokens: (usage?.inputTokens ?? 0) + num(u.input_tokens),
        outputTokens: (usage?.outputTokens ?? 0) + num(u.output_tokens),
        cachedTokens: (usage?.cachedTokens ?? 0) + num(u.cached_input_tokens),
        costUsd: null,
      }
    } else if (cli === "agy" && ev.event === "result") {
      const u = ((ev.result as Record<string, unknown> | undefined)?.usage ?? {}) as Record<string, unknown>
      usage = {
        inputTokens: num(u.input_tokens),
        outputTokens: num(u.output_tokens),
        cachedTokens: num(u.cache_read_tokens),
        costUsd: null,
      }
    }
  }
  return usage
}
