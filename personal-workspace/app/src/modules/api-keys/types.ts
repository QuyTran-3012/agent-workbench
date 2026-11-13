import type { ProviderCategory, ProviderType } from "./registry"

export type KeyStatus = "configured" | "missing" | "error"

export interface ApiProviderModelView {
  id: string
  providerId: string
  name: string
  modelKey: string
  isEnabled: boolean
  createdAt: string
  updatedAt: string
}

export interface ApiProviderView {
  id: string
  name: string
  providerType: ProviderType
  providerLabel: string
  category: ProviderCategory
  isAiProvider: boolean
  baseUrl: string
  defaultModel: string | null
  models: ApiProviderModelView[]
  status: KeyStatus
  isDefaultAi: boolean
  isUsedByScriptwriter: boolean
  errorMessage: string | null
  description: string | null
  maskedKey: string | null
  hasKey: boolean
  supportsTestConnection: boolean
  lastTestedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateApiProviderInput {
  name: string
  providerType: ProviderType
  baseUrl?: string
  defaultModel?: string | null
  apiKey?: string
  description?: string | null
  initialModels?: Array<{ name: string; modelKey: string }>
}

export interface UpdateApiProviderInput {
  name: string
  baseUrl?: string
  defaultModel?: string | null
  apiKey?: string
  description?: string | null
}

export interface CreateProviderModelInput {
  providerId: string
  name: string
  modelKey: string
  isEnabled?: boolean
}

export interface UpdateProviderModelInput {
  modelId: string
  name?: string
  modelKey?: string
  isEnabled?: boolean
}

export type ActionResult<T = void> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; code: string; message: string }
