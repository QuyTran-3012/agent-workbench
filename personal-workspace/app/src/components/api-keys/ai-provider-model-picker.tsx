"use client"

import Link from "next/link"
import { AlertTriangle, Bot, ChevronDown, Cpu, KeyRound } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { ApiProviderView } from "@/modules/api-keys/types"

export interface AiProviderModelPickerValue {
  providerId: string | null
  modelId: string | null
}

export interface AiProviderModelPickerProps {
  value: AiProviderModelPickerValue
  onChange: (value: AiProviderModelPickerValue) => void
  providers: ApiProviderView[]
  purpose?: string
  disabled?: boolean
  locale?: Locale
}

export function AiProviderModelPicker({
  value,
  onChange,
  providers,
  purpose = "general",
  disabled = false,
  locale = "vi",
}: AiProviderModelPickerProps) {
  const isVi = locale === "vi"

  // Chỉ hiển thị các AI Provider
  const aiProviders = providers.filter((p) => p.isAiProvider)

  // Provider đang được chọn
  const selectedProvider = aiProviders.find((p) => p.id === value.providerId)

  // Danh sách model của provider đang chọn
  const availableModels = selectedProvider?.models.filter((m) => m.isEnabled) ?? []

  function handleProviderChange(newProviderId: string) {
    if (!newProviderId) {
      onChange({ providerId: null, modelId: null })
      return
    }

    const provider = aiProviders.find((p) => p.id === newProviderId)
    const models = provider?.models.filter((m) => m.isEnabled) ?? []
    // Tự động chọn model đầu tiên nếu có
    const defaultModelId = models.length > 0 ? models[0].id : null

    onChange({
      providerId: newProviderId,
      modelId: defaultModelId,
    })
  }

  function handleModelChange(newModelId: string) {
    onChange({
      providerId: value.providerId,
      modelId: newModelId || null,
    })
  }

  return (
    <div className="flex flex-col gap-4" data-purpose={purpose}>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Chọn Provider */}
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground dark:text-slate-200">
            <Bot className="size-3.5 shrink-0 text-primary dark:text-teal-400" />
            <span>{isVi ? "Nhà cung cấp AI" : "AI Provider"}</span>
          </label>
          <div className="relative">
            <select
              value={value.providerId ?? ""}
              disabled={disabled}
              onChange={(e) => handleProviderChange(e.target.value)}
              className={cn(
                "flex h-10 w-full appearance-none items-center rounded-lg border border-input bg-background dark:border-slate-800 dark:bg-[#0c121e] px-3.5 pr-10 text-sm font-normal text-foreground dark:text-slate-100 shadow-xs transition-colors",
                "focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:focus:border-teal-400 dark:focus:ring-teal-400/20",
                "disabled:cursor-not-allowed disabled:opacity-50",
                "dark:[color-scheme:dark] [color-scheme:light]"
              )}
            >
              <option
                value=""
                className="bg-background text-foreground dark:bg-[#0c121e] dark:text-slate-100 py-1.5"
              >
                {isVi ? "-- Chọn nhà cung cấp AI --" : "-- Select AI Provider --"}
              </option>
              {aiProviders.map((p) => {
                const modelCount = p.models.length
                const modelCountLabel = isVi
                  ? ` (${modelCount} model)`
                  : ` (${modelCount} models)`
                const keyStatusLabel = p.hasKey ? "" : isVi ? " [Chưa có key]" : " [Missing key]"
                return (
                  <option
                    key={p.id}
                    value={p.id}
                    className="bg-background text-foreground dark:bg-[#0c121e] dark:text-slate-100 py-1.5"
                  >
                    {p.name} ({p.providerLabel}){modelCountLabel}{keyStatusLabel}
                  </option>
                )
              })}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground dark:text-slate-400" />
          </div>
          <p className="text-xs text-muted-foreground dark:text-slate-400 leading-normal">
            {isVi
              ? "Chọn provider có API key hợp lệ đã cấu hình trong Cài đặt."
              : "Select a configured provider from Settings."}
          </p>
        </div>

        {/* Chọn Model */}
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground dark:text-slate-200">
            <Cpu className="size-3.5 shrink-0 text-primary dark:text-teal-400" />
            <span>{isVi ? "Mô hình (Model)" : "Model"}</span>
          </label>
          <div className="relative">
            <select
              value={value.modelId ?? ""}
              disabled={disabled || !value.providerId || availableModels.length === 0}
              onChange={(e) => handleModelChange(e.target.value)}
              className={cn(
                "flex h-10 w-full appearance-none items-center rounded-lg border border-input bg-background dark:border-slate-800 dark:bg-[#0c121e] px-3.5 pr-10 text-sm font-normal text-foreground dark:text-slate-100 shadow-xs transition-colors",
                "focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:focus:border-teal-400 dark:focus:ring-teal-400/20",
                "disabled:cursor-not-allowed disabled:opacity-50",
                "dark:[color-scheme:dark] [color-scheme:light]"
              )}
            >
              {!value.providerId ? (
                <option
                  value=""
                  className="bg-background text-foreground dark:bg-[#0c121e] dark:text-slate-100 py-1.5"
                >
                  {isVi ? "-- Hãy chọn provider trước --" : "-- Select provider first --"}
                </option>
              ) : availableModels.length === 0 ? (
                <option
                  value=""
                  className="bg-background text-foreground dark:bg-[#0c121e] dark:text-slate-100 py-1.5"
                >
                  {isVi ? "-- Chưa có model khả dụng --" : "-- No enabled models --"}
                </option>
              ) : (
                availableModels.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    className="bg-background text-foreground dark:bg-[#0c121e] dark:text-slate-100 py-1.5"
                  >
                    {m.name} ({m.modelKey})
                  </option>
                ))
              )}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground dark:text-slate-400" />
          </div>
          <p className="text-xs text-muted-foreground dark:text-slate-400 leading-normal">
            {isVi
              ? "Model được sử dụng để sinh nội dung kịch bản."
              : "Model used for AI generation."}
          </p>
        </div>
      </div>

      {/* Cảnh báo khi Provider chưa có model nào */}
      {selectedProvider && selectedProvider.models.length === 0 && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="size-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">
              {isVi
                ? `Nhà cung cấp "${selectedProvider.name}" chưa có mô hình nào.`
                : `Provider "${selectedProvider.name}" has no models configured.`}
            </p>
            <p className="text-amber-700/90 dark:text-amber-400/90">
              {isVi
                ? "Vui lòng vào Cài đặt > Khóa API & Nhà cung cấp để thêm ít nhất 1 mô hình trước khi sử dụng."
                : "Please go to Settings > API Keys to add at least 1 model before using."}
            </p>
            <div>
              <Link
                href="/settings/api-keys"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-6 text-[11px] px-2 bg-background mt-1")}
              >
                <KeyRound className="size-3 mr-1" />
                <span>{isVi ? "Thêm model trong Cài đặt" : "Add models in Settings"}</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Cảnh báo khi Provider chưa có key */}
      {selectedProvider && !selectedProvider.hasKey && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
          <AlertTriangle className="size-4 shrink-0" />
          <span>
            {isVi
              ? `Nhà cung cấp "${selectedProvider.name}" chưa được cấu hình API key. Hãy cập nhật key trước khi sinh kịch bản.`
              : `Provider "${selectedProvider.name}" is missing an API key.`}
          </span>
        </div>
      )}
    </div>
  )
}
