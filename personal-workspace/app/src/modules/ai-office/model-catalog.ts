// Refresh model lists on CLI upgrades: claude --help, codex debug models, agy models

export type ModelCli = "claude" | "agy" | "codex"

export interface CliCatalogEntry {
  defaultModel: string
  models: readonly string[]
  efforts: readonly string[]
}

export const MODEL_CATALOG = {
  claude: {
    defaultModel: "opus",
    models: [
      "opus",
      "sonnet",
      "haiku",
      "fable",
      "claude-opus-5-5",
      "claude-sonnet-5-5",
      "claude-haiku-5-5",
      "claude-fable-5-2",
    ],
    efforts: ["low", "medium", "high", "xhigh", "max"],
  },
  codex: {
    defaultModel: "gpt-6-luna",
    models: [
      "gpt-6.2-sol",
      "gpt-6.2-astra",
      "gpt-6.1-terra",
      "gpt-6.1-sol",
      "gpt-6-astra",
      "gpt-6-sol",
      "gpt-6-luna",
      "gpt-5.6-sol",
      "gpt-5.6-terra",
      "gpt-5.6-luna",
    ],
    efforts: ["low", "medium", "high", "xhigh", "max", "ultra"],
  },
  agy: {
    defaultModel: "gemini-4-hydrogen-medium",
    models: [
      "gemini-4-hydrogen-xhigh",
      "gemini-4-hydrogen-high",
      "gemini-4-hydrogen-medium",
      "gemini-4-hydrogen-low",
      "claude-sonnet-4-6",
      "claude-opus-4-6-thinking",
      "gpt-oss-120b-medium",
    ],
    // agy encodes effort in the model id; `--effort` is rejected (verified 1.5.13, 2026-11-20).
    efforts: [],
  },
} as const satisfies Record<ModelCli, CliCatalogEntry>

export const LEGACY_AGY_MODELS: Record<string, string> = {
  "gemini-3.8-flash-low": "gemini-4-hydrogen-low",
  "gemini-3.8-flash-medium": "gemini-4-hydrogen-medium",
  "gemini-3.8-flash-high": "gemini-4-hydrogen-high",
}

export function resolveAgyModel(id: string): string {
  return LEGACY_AGY_MODELS[id] ?? id
}

const BASE_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const
const CODEX_EFFORTS_WITH_ULTRA = [...BASE_EFFORTS, "ultra"] as const

export function isModelCli(cli: string): cli is ModelCli {
  return cli in MODEL_CATALOG
}

export function modelsFor(cli?: string | null): readonly string[] {
  if (cli && cli in MODEL_CATALOG) {
    return MODEL_CATALOG[cli as ModelCli].models
  }
  return []
}

export function defaultModel(cli?: string | null): string | undefined {
  if (cli && cli in MODEL_CATALOG) {
    return MODEL_CATALOG[cli as ModelCli].defaultModel
  }
  return undefined
}

export function effortsFor(cli?: string | null, model?: string | null): readonly string[] {
  if (cli === "agy") return []
  if (cli === "claude") {
    return BASE_EFFORTS
  }
  if (cli === "codex") {
    if (model && model.endsWith("-luna")) {
      return BASE_EFFORTS
    }
    return CODEX_EFFORTS_WITH_ULTRA
  }
  return []
}

export function isValidSelection(
  cli?: string | null,
  model?: string | null,
  effort?: string | null
): boolean {
  if (!cli || !isModelCli(cli)) return false
  if (!model || !modelsFor(cli).includes(model)) return false
  if (effort === undefined || effort === null || effort.trim() === "") return true
  return effortsFor(cli, model).includes(effort.trim())
}
