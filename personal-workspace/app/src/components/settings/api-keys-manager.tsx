"use client"
import { copyText } from "@/lib/copy-text"

import { useState, useTransition } from "react"
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ModelListPicker } from "@/components/settings/model-list-picker"
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  addProviderModelAction,
  createApiProviderAction,
  deleteApiProviderAction,
  deleteProviderModelAction,
  revealApiProviderKeyAction,
  testApiProviderConnectionAction,
  toggleProviderModelAction,
  updateApiProviderAction,
  updateProviderModelAction,
} from "@/modules/api-keys/actions"
import {
  ALL_PROVIDER_TYPES,
  getProviderDefinition,
  PROVIDER_REGISTRY,
  type ProviderType,
} from "@/modules/api-keys/registry"
import type {
  ApiProviderModelView,
  ApiProviderView,
} from "@/modules/api-keys/types"

interface ApiKeysManagerProps {
  locale: Locale
  initialProviders: ApiProviderView[]
}

export function ApiKeysManager({
  locale,
  initialProviders,
}: ApiKeysManagerProps) {
  const isVi = locale === "vi"
  const t = dictionaries[locale].apiKeys
  const [providers, setProviders] = useState<ApiProviderView[]>(initialProviders)
  const [isPending, startTransition] = useTransition()

  // State cho Add / Edit Provider Modal
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingProvider, setEditingProvider] = useState<ApiProviderView | null>(
    null
  )

  // Form State Provider
  const [formType, setFormType] = useState<ProviderType>("youtube")
  const [formName, setFormName] = useState("")
  const [formApiKey, setFormApiKey] = useState("")
  const [formBaseUrl, setFormBaseUrl] = useState(
    PROVIDER_REGISTRY.youtube.defaultBaseUrl
  )
  const [formDefaultModel, setFormDefaultModel] = useState("")
  const [formDescription, setFormDescription] = useState("")
  const [formError, setFormError] = useState<string | null>(null)

  // State Reveal / Hide / Copy key
  const [revealedKey, setRevealedKey] = useState<string | null>(null)
  const [isKeyRevealed, setIsKeyRevealed] = useState(false)
  const [isKeyVisible, setIsKeyVisible] = useState(false)
  const [revealConfirmOpen, setRevealConfirmOpen] = useState(false)
  const [isRevealing, setIsRevealing] = useState(false)
  const [hasCopied, setHasCopied] = useState(false)

  // State cho Model Modal (thêm / sửa model của AI provider)
  const [modelDialogOpen, setModelDialogOpen] = useState(false)
  const [editingModel, setEditingModel] = useState<ApiProviderModelView | null>(
    null
  )
  const [modelFormName, setModelFormName] = useState("")
  const [modelFormKey, setModelFormKey] = useState("")
  const [modelFormError, setModelFormError] = useState<string | null>(null)

  // State cho Delete Model Confirmation Modal
  const [deleteModelTarget, setDeleteModelTarget] =
    useState<ApiProviderModelView | null>(null)
  const [deleteModelError, setDeleteModelError] = useState<string | null>(null)

  // State cho Delete Provider Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<ApiProviderView | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // State kiểm tra kết nối (Map id -> boolean loading / message)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [actionNotice, setActionNotice] = useState<{
    id?: string
    ok: boolean
    message: string
  } | null>(null)

  function openAddDialog() {
    setEditingProvider(null)
    setFormType("youtube")
    setFormName("")
    setFormApiKey("")
    setFormBaseUrl(PROVIDER_REGISTRY.youtube.defaultBaseUrl)
    setFormDefaultModel("")
    setFormDescription("")
    setFormError(null)

    // Reset reveal state
    setRevealedKey(null)
    setIsKeyRevealed(false)
    setIsKeyVisible(false)
    setHasCopied(false)

    setDialogOpen(true)
  }

  function openEditDialog(item: ApiProviderView) {
    setEditingProvider(item)
    setFormType(item.providerType)
    setFormName(item.name)
    setFormApiKey("") // Để trống khi edit, không đưa key thô
    setFormBaseUrl(item.baseUrl)
    setFormDefaultModel(item.defaultModel ?? "")
    setFormDescription(item.description ?? "")
    setFormError(null)

    // Reset reveal state
    setRevealedKey(null)
    setIsKeyRevealed(false)
    setIsKeyVisible(false)
    setHasCopied(false)

    setDialogOpen(true)
  }

  function handleCloseDialog(open: boolean) {
    setDialogOpen(open)
    if (!open) {
      // Dọn dẹp an toàn khi đóng modal
      setRevealedKey(null)
      setIsKeyRevealed(false)
      setIsKeyVisible(false)
      setHasCopied(false)
      setEditingProvider(null)
    }
  }

  function handleTypeChange(newType: ProviderType) {
    setFormType(newType)
    const def = PROVIDER_REGISTRY[newType]
    if (def) {
      setFormBaseUrl(def.defaultBaseUrl)
      setFormDefaultModel(def.defaultModel ?? "")
    }
  }

  // Quản lý Reveal Key
  function handleToggleRevealClick() {
    if (!isKeyRevealed) {
      setRevealConfirmOpen(true)
    } else {
      setIsKeyVisible((prev) => !prev)
    }
  }

  async function handleConfirmRevealKey() {
    if (!editingProvider) return
    setIsRevealing(true)
    try {
      const res = await revealApiProviderKeyAction(editingProvider.id)
      if (res.ok && res.data) {
        setRevealedKey(res.data.apiKey)
        setIsKeyRevealed(true)
        setIsKeyVisible(true)
        setRevealConfirmOpen(false)
      } else {
        setFormError(res.message || "Không thể tải API key.")
        setRevealConfirmOpen(false)
      }
    } catch {
      setFormError("Lỗi khi kết nối đến máy chủ để giải mã key.")
      setRevealConfirmOpen(false)
    } finally {
      setIsRevealing(false)
    }
  }

  async function handleCopyKey() {
    if (!revealedKey) return
    try {
      await copyText(revealedKey)
      setHasCopied(true)
      setActionNotice({
        ok: true,
        message: isVi ? "Đã sao chép API key vào clipboard." : "API key copied to clipboard.",
      })
      setTimeout(() => setHasCopied(false), 2500)
    } catch {
      setActionNotice({
        ok: false,
        message: isVi ? "Không thể sao chép vào clipboard." : "Failed to copy to clipboard.",
      })
    }
  }

  // Quản lý Models của Provider
  function openAddModelDialog() {
    setEditingModel(null)
    setModelFormName("")
    setModelFormKey("")
    setModelFormError(null)
    setModelDialogOpen(true)
  }

  function openEditModelDialog(model: ApiProviderModelView) {
    setEditingModel(model)
    setModelFormName(model.name)
    setModelFormKey(model.modelKey)
    setModelFormError(null)
    setModelDialogOpen(true)
  }

  function handleSaveModel(e: React.FormEvent) {
    e.preventDefault()
    if (!editingProvider) return
    setModelFormError(null)

    const name = modelFormName.trim()
    const modelKey = modelFormKey.trim()

    if (!name) {
      setModelFormError(isVi ? "Vui lòng nhập tên mô hình." : "Model name is required.")
      return
    }
    if (!modelKey) {
      setModelFormError(isVi ? "Vui lòng nhập mã mô hình (Model key)." : "Model key is required.")
      return
    }

    startTransition(async () => {
      if (editingModel) {
        const res = await updateProviderModelAction({
          modelId: editingModel.id,
          name,
          modelKey,
        })
        if (!res.ok) {
          setModelFormError(res.message)
          return
        }

        if (res.data) {
          const updatedModel = res.data
          setEditingProvider((prev) =>
            prev
              ? {
                  ...prev,
                  models: prev.models.map((m) =>
                    m.id === updatedModel.id ? updatedModel : m
                  ),
                }
              : null
          )
          setProviders((prev) =>
            prev.map((p) =>
              p.id === editingProvider.id
                ? {
                    ...p,
                    models: p.models.map((m) =>
                      m.id === updatedModel.id ? updatedModel : m
                    ),
                  }
                : p
            )
          )
        }
      } else {
        const res = await addProviderModelAction({
          providerId: editingProvider.id,
          name,
          modelKey,
        })
        if (!res.ok) {
          setModelFormError(res.message)
          return
        }

        if (res.data) {
          const newModel = res.data
          setEditingProvider((prev) =>
            prev
              ? {
                  ...prev,
                  models: [...prev.models, newModel],
                }
              : null
          )
          setProviders((prev) =>
            prev.map((p) =>
              p.id === editingProvider.id
                ? {
                    ...p,
                    models: [...p.models, newModel],
                  }
                : p
            )
          )
        }
      }

      setModelDialogOpen(false)
    })
  }

  function handleToggleModel(modelId: string) {
    if (!editingProvider) return
    startTransition(async () => {
      const res = await toggleProviderModelAction(modelId)
      if (res.ok && res.data) {
        const updated = res.data
        setEditingProvider((prev) =>
          prev
            ? {
                ...prev,
                models: prev.models.map((m) =>
                  m.id === updated.id ? updated : m
                ),
              }
            : null
        )
        setProviders((prev) =>
          prev.map((p) =>
            p.id === editingProvider.id
              ? {
                  ...p,
                  models: p.models.map((m) =>
                    m.id === updated.id ? updated : m
                  ),
                }
              : p
          )
        )
      }
    })
  }

  function handleDeleteModel() {
    if (!deleteModelTarget || !editingProvider) return
    setDeleteModelError(null)

    startTransition(async () => {
      const res = await deleteProviderModelAction(deleteModelTarget.id)
      if (!res.ok) {
        setDeleteModelError(res.message)
        return
      }

      setEditingProvider((prev) =>
        prev
          ? {
              ...prev,
              models: prev.models.filter((m) => m.id !== deleteModelTarget.id),
            }
          : null
      )
      setProviders((prev) =>
        prev.map((p) =>
          p.id === editingProvider.id
            ? {
                ...p,
                models: p.models.filter((m) => m.id !== deleteModelTarget.id),
              }
            : p
        )
      )
      setDeleteModelTarget(null)
    })
  }

  // Quản lý Submit Form Provider
  function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)

    if (!formName.trim()) {
      setFormError(
        isVi ? "Vui lòng nhập tên provider." : "Provider name is required."
      )
      return
    }

    const currentDef = PROVIDER_REGISTRY[formType]
    if (currentDef?.isBaseUrlRequired && !formBaseUrl.trim()) {
      setFormError(isVi ? "Base URL là bắt buộc." : "Base URL is required.")
      return
    }

    startTransition(async () => {
      if (editingProvider) {
        // Cập nhật provider (providerType giữ nguyên)
        const res = await updateApiProviderAction(editingProvider.id, {
          name: formName.trim(),
          baseUrl:
            currentDef?.isBaseUrlEditable === false
              ? currentDef.defaultBaseUrl
              : formBaseUrl.trim(),
          defaultModel: currentDef?.isAiProvider ? formDefaultModel.trim() || null : null,
          apiKey: formApiKey.trim() || undefined,
          description: formDescription.trim() || null,
        })

        if (!res.ok) {
          setFormError(res.message)
          return
        }

        if (res.data) {
          const updatedView = res.data
          setProviders((prev) =>
            prev.map((p) => (p.id === updatedView.id ? updatedView : p))
          )
        }
        handleCloseDialog(false)
        setActionNotice({
          ok: true,
          message:
            isVi
              ? "Cập nhật provider thành công."
              : "Provider updated successfully.",
        })
      } else {
        // Tạo mới
        const res = await createApiProviderAction({
          name: formName.trim(),
          providerType: formType,
          baseUrl:
            currentDef?.isBaseUrlEditable === false
              ? currentDef.defaultBaseUrl
              : formBaseUrl.trim(),
          defaultModel: currentDef?.isAiProvider ? formDefaultModel.trim() || null : null,
          apiKey: formApiKey.trim() || undefined,
          description: formDescription.trim() || null,
        })

        if (!res.ok) {
          setFormError(res.message)
          return
        }

        if (res.data) {
          const newView = res.data
          setProviders((prev) => [newView, ...prev])
        }
        handleCloseDialog(false)
        setActionNotice({
          ok: true,
          message:
            isVi
              ? "Đã thêm API provider mới."
              : "API provider created successfully.",
        })
      }
    })
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return
    setDeleteError(null)

    startTransition(async () => {
      const res = await deleteApiProviderAction(deleteTarget.id)
      if (!res.ok) {
        setDeleteError(res.message)
        return
      }

      setProviders((prev) => prev.filter((p) => p.id !== deleteTarget.id))
      setDeleteTarget(null)
      setActionNotice({
        ok: true,
        message: isVi ? "Đã xóa API provider." : "API provider deleted.",
      })
    })
  }

  function handleTestConnection(item: ApiProviderView) {
    if (!item.supportsTestConnection || !item.hasKey) return
    setTestingId(item.id)
    setActionNotice(null)

    startTransition(async () => {
      try {
        const res = await testApiProviderConnectionAction(item.id)
        if (res.ok) {
          setProviders((prev) =>
            prev.map((p) =>
              p.id === item.id
                ? {
                    ...p,
                    status: "configured",
                    errorMessage: null,
                    lastTestedAt: new Date().toISOString(),
                  }
                : p
            )
          )
          setActionNotice({
            id: item.id,
            ok: true,
            message: res.message || t.testSuccess,
          })
        } else {
          setProviders((prev) =>
            prev.map((p) =>
              p.id === item.id
                ? {
                    ...p,
                    status: "error",
                    errorMessage: res.message,
                    lastTestedAt: new Date().toISOString(),
                  }
                : p
            )
          )
          setActionNotice({
            id: item.id,
            ok: false,
            message: res.message,
          })
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Error"
        setActionNotice({
          id: item.id,
          ok: false,
          message: msg,
        })
      } finally {
        setTestingId(null)
      }
    })
  }

  const currentFormDef = getProviderDefinition(formType)

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b pb-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{t.title}</h2>
          <p className="text-sm text-muted-foreground mt-1">{t.description}</p>
        </div>
        <div>
          <Button onClick={openAddDialog} className="w-full sm:w-auto">
            <Plus className="size-4 mr-1.5" />
            {t.addApiButton}
          </Button>
        </div>
      </div>

      {/* Thông báo chung */}
      {actionNotice && !actionNotice.id && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-lg border p-3 text-sm transition-all",
            actionNotice.ok
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          )}
        >
          {actionNotice.ok ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <AlertCircle className="size-4 shrink-0" />
          )}
          <span>{actionNotice.message}</span>
        </div>
      )}

      {/* Danh sách Providers */}
      {providers.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center p-10 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted mb-4">
              <KeyRound className="size-6 text-muted-foreground" />
            </div>
            <h3 className="text-base font-semibold">{t.emptyTitle}</h3>
            <p className="text-sm text-muted-foreground max-w-sm mt-1 mb-6">
              {t.emptyDescription}
            </p>
            <Button onClick={openAddDialog} variant="outline">
              <Plus className="size-4 mr-1.5" />
              {t.addApiButton}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-1 lg:grid-cols-1">
          {providers.map((item) => {
            const isTestingThis = testingId === item.id
            const itemNotice =
              actionNotice?.id === item.id ? actionNotice : null

            return (
              <Card key={item.id} className="relative overflow-hidden">
                <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base font-semibold">
                        {item.name}
                      </CardTitle>

                      {/* Provider Type Badge */}
                      <span className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/60 px-2 py-0.5 text-xs font-medium text-foreground">
                        {item.providerType === "youtube" ? (
                          <Video className="size-3 text-red-500" />
                        ) : item.isAiProvider ? (
                          <Bot className="size-3 text-blue-500" />
                        ) : (
                          <Code2 className="size-3 text-muted-foreground" />
                        )}
                        <span>{item.providerLabel}</span>
                      </span>

                      {/* YouTube Scriptwriter Badge */}
                      {(item.isUsedByScriptwriter || item.isDefaultAi) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/10 px-2 py-0.5 text-xs font-medium text-purple-700 dark:text-purple-400">
                          <Sparkles className="size-3" />
                          <span>
                            {isVi
                              ? "Đang dùng cho YouTube Scriptwriter"
                              : "Active for YouTube Scriptwriter"}
                          </span>
                        </span>
                      )}

                      {/* Status Badge */}
                      {item.status === "configured" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="size-3" />
                          <span>{t.statusConfigured}</span>
                        </span>
                      )}
                      {item.status === "missing" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                          <AlertTriangle className="size-3" />
                          <span>{t.statusMissing}</span>
                        </span>
                      )}
                      {item.status === "error" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                          <AlertCircle className="size-3" />
                          <span>{t.statusError}</span>
                        </span>
                      )}
                    </div>

                    {item.description && (
                      <CardDescription className="text-xs text-muted-foreground line-clamp-2">
                        {item.description}
                      </CardDescription>
                    )}
                  </div>

                  {/* Actions buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-start mt-2 sm:mt-0">
                    {/* Test connection */}
                    {item.supportsTestConnection ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleTestConnection(item)}
                        disabled={!item.hasKey || isTestingThis}
                        title={
                          !item.hasKey
                            ? isVi
                              ? "Thêm API key trước khi kiểm tra"
                              : "Add API key before testing"
                            : t.testConnection
                        }
                        className={cn(
                          "h-8 px-2.5 text-xs",
                          !item.hasKey && "opacity-50 cursor-not-allowed"
                        )}
                      >
                        {isTestingThis ? (
                          <LoaderCircle className="size-3.5 animate-spin mr-1.5" />
                        ) : (
                          <RefreshCw className="size-3.5 mr-1.5" />
                        )}
                        <span>
                          {isTestingThis ? t.testing : t.testConnection}
                        </span>
                      </Button>
                    ) : (
                      <span
                        className="inline-flex items-center text-xs text-muted-foreground px-2.5 py-1.5 bg-muted/40 rounded-md border border-border/50 select-none"
                        title={
                          isVi
                            ? "Chưa hỗ trợ kiểm tra tự động"
                            : "Automated test not supported"
                        }
                      >
                        {isVi
                          ? "Chưa hỗ trợ kiểm tra tự động"
                          : "Test not supported"}
                      </span>
                    )}

                    {/* Edit */}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditDialog(item)}
                      className="h-8 px-2.5 text-xs"
                    >
                      <Pencil className="size-3.5 mr-1" />
                      <span>{t.edit}</span>
                    </Button>

                    {/* Delete */}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setDeleteTarget(item)
                        setDeleteError(null)
                      }}
                      className="h-8 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3.5 mr-1" />
                      <span>{t.delete}</span>
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="pt-0 pb-3 space-y-2.5">
                  <div className="grid grid-cols-1 gap-2.5 text-xs text-muted-foreground sm:grid-cols-2 md:grid-cols-3 bg-muted/30 p-2.5 rounded-lg border border-border/50">
                    <div>
                      <span className="font-medium text-foreground block mb-0.5">
                        {t.baseUrlLabel}:
                      </span>
                      <span className="font-mono break-all text-xs select-all text-foreground/80">
                        {item.baseUrl || "—"}
                      </span>
                    </div>

                    <div>
                      <span className="font-medium text-foreground block mb-0.5">
                        {t.apiKeyLabel}:
                      </span>
                      <span className="font-mono text-xs text-foreground/80">
                        {item.maskedKey}
                      </span>
                    </div>

                    <div>
                      <span className="font-medium text-foreground block mb-0.5">
                        {isVi ? "Số lượng mô hình:" : "Models count:"}
                      </span>
                      <span className="text-xs text-foreground/80">
                        {item.isAiProvider
                          ? `${item.models.length} ${isVi ? "mô hình" : "models"}`
                          : "—"}
                      </span>
                    </div>

                    {/* Danh sách models tóm tắt */}
                    {item.isAiProvider && (
                      <div className="col-span-full pt-1.5 border-t border-border/40">
                        <span className="font-medium text-foreground block mb-1">
                          {isVi ? "Mô hình khả dụng:" : "Available Models:"}
                        </span>
                        {item.models.length === 0 ? (
                          <span className="text-amber-600 dark:text-amber-400 text-xs italic">
                            {isVi
                              ? "Chưa có mô hình nào. Hãy bấm 'Sửa' để thêm mô hình."
                              : "No models configured. Click 'Edit' to add models."}
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {item.models.map((m) => (
                              <span
                                key={m.id}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-mono",
                                  m.isEnabled
                                    ? "bg-background text-foreground border border-border/60"
                                    : "bg-muted/40 text-muted-foreground line-through border border-border/30"
                                )}
                              >
                                <span>{m.name}</span>
                                <span className="text-muted-foreground text-[10px]">
                                  ({m.modelKey})
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Thông báo lỗi kết nối nếu có */}
                  {item.errorMessage && (
                    <div className="flex items-start gap-1.5 rounded-md border border-destructive/20 bg-destructive/10 p-2 text-xs text-destructive">
                      <AlertCircle className="size-3.5 mt-0.5 shrink-0" />
                      <span>{item.errorMessage}</span>
                    </div>
                  )}

                  {/* Kết quả kiểm tra kết nối tức thì */}
                  {itemNotice && (
                    <div
                      className={cn(
                        "flex items-start gap-1.5 rounded-md border p-2 text-xs transition-all",
                        itemNotice.ok
                          ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "border-destructive/20 bg-destructive/10 text-destructive"
                      )}
                    >
                      {itemNotice.ok ? (
                        <CheckCircle2 className="size-3.5 mt-0.5 shrink-0" />
                      ) : (
                        <AlertCircle className="size-3.5 mt-0.5 shrink-0" />
                      )}
                      <span>{itemNotice.message}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Dialog Add / Edit API Provider */}
      <Dialog open={dialogOpen} onOpenChange={handleCloseDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleSubmitForm} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>
                {editingProvider ? t.dialogEditTitle : t.dialogAddTitle}
              </DialogTitle>
              <DialogDescription>
                {editingProvider
                  ? isVi
                    ? "Chỉnh sửa thông tin, mô hình hoặc thay API key mới."
                    : "Update provider information, models, or replace API key."
                  : isVi
                    ? "Thêm một API provider mới để tích hợp vào hệ sinh thái ứng dụng."
                    : "Add a new API provider to integrate into your workspace."}
              </DialogDescription>
            </DialogHeader>

            {formError && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <FieldGroup className="gap-3.5">
              {/* Provider Type (Cố định sau khi tạo) */}
              <Field>
                <FieldLabel>{t.providerTypeLabel}</FieldLabel>
                {editingProvider ? (
                  <div className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2 text-sm font-medium text-foreground">
                    <span>{editingProvider.providerLabel}</span>
                    <span className="text-xs text-muted-foreground">
                      {isVi ? "(Loại cố định)" : "(Fixed type)"}
                    </span>
                  </div>
                ) : (
                  <div className="relative">
                    <select
                      value={formType}
                      onChange={(e) =>
                        handleTypeChange(e.target.value as ProviderType)
                      }
                      className="flex h-10 w-full appearance-none items-center rounded-lg border border-input bg-background dark:border-slate-800 dark:bg-[#0c121e] px-3.5 pr-10 text-sm font-normal text-foreground dark:text-slate-100 shadow-xs transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 dark:focus:border-teal-400 dark:focus:ring-teal-400/20 dark:[color-scheme:dark] [color-scheme:light]"
                    >
                      {ALL_PROVIDER_TYPES.map((type) => {
                        const def = PROVIDER_REGISTRY[type]
                        return (
                          <option
                            key={type}
                            value={type}
                            className="bg-background text-foreground dark:bg-[#0c121e] dark:text-slate-100 py-1.5"
                          >
                            {def.label}
                          </option>
                        )
                      })}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground dark:text-slate-400" />
                  </div>
                )}
                {currentFormDef?.description && (
                  <FieldDescription>
                    {currentFormDef.description}
                  </FieldDescription>
                )}
              </Field>

              {/* Provider Name */}
              <Field>
                <FieldLabel>{t.providerNameLabel}</FieldLabel>
                <Input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={t.providerNamePlaceholder}
                  required
                />
              </Field>

              {/* API Key với Reveal / Hide / Copy */}
              <Field>
                <div className="flex items-center justify-between">
                  <FieldLabel>{t.apiKeyLabel}</FieldLabel>
                  {editingProvider && editingProvider.hasKey && (
                    <div className="flex items-center gap-1">
                      {/* Nút bật/tắt Reveal key */}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleToggleRevealClick}
                        className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
                        title={
                          isKeyRevealed
                            ? isKeyVisible
                              ? "Ẩn khóa bí mật"
                              : "Hiện khóa bí mật"
                            : "Hiển thị khóa bí mật đã lưu"
                        }
                      >
                        {isKeyRevealed ? (
                          isKeyVisible ? (
                            <EyeOff className="size-3.5 mr-1" />
                          ) : (
                            <Eye className="size-3.5 mr-1" />
                          )
                        ) : (
                          <Eye className="size-3.5 mr-1" />
                        )}
                        <span>
                          {isKeyRevealed
                            ? isKeyVisible
                              ? isVi
                                ? "Ẩn"
                                : "Hide"
                              : isVi
                                ? "Hiện"
                                : "Show"
                            : isVi
                              ? "Hiện key"
                              : "Reveal key"}
                        </span>
                      </Button>

                      {/* Nút Copy key khi đã reveal */}
                      {isKeyRevealed && revealedKey && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleCopyKey}
                          className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
                          title="Sao chép khóa bí mật vào clipboard"
                        >
                          {hasCopied ? (
                            <Check className="size-3.5 mr-1 text-emerald-600" />
                          ) : (
                            <Copy className="size-3.5 mr-1" />
                          )}
                          <span>
                            {hasCopied
                              ? isVi
                                ? "Đã chép"
                                : "Copied"
                              : "Copy"}
                          </span>
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                <div className="relative">
                  <Input
                    type={isKeyRevealed && isKeyVisible ? "text" : "password"}
                    value={
                      isKeyRevealed && isKeyVisible
                        ? formApiKey || revealedKey || ""
                        : formApiKey
                    }
                    onChange={(e) => setFormApiKey(e.target.value)}
                    placeholder={
                      editingProvider
                        ? editingProvider.hasKey
                          ? isKeyRevealed
                            ? isVi
                              ? "Nhập key mới nếu muốn thay thế..."
                              : "Enter new key to replace..."
                            : `Key: ${editingProvider.maskedKey}`
                          : t.apiKeyPlaceholder
                        : t.apiKeyPlaceholder
                    }
                    autoComplete="new-password"
                    className="font-mono text-xs"
                  />
                </div>

                <FieldDescription>
                  {isVi
                    ? "Khóa API được mã hóa an toàn bằng AES-256-GCM. Không bao giờ lưu vào client storage."
                    : "Encrypted securely using AES-256-GCM."}
                </FieldDescription>
              </Field>

              {/* Base URL */}
              <Field>
                <FieldLabel>{t.baseUrlLabel}</FieldLabel>
                {currentFormDef?.isBaseUrlEditable === false ? (
                  <>
                    <Input
                      type="url"
                      value={currentFormDef.defaultBaseUrl}
                      disabled
                      className="bg-muted text-muted-foreground cursor-not-allowed font-mono text-xs"
                    />
                    <FieldDescription>
                      {isVi
                        ? "Khóa cố định endpoint chính thức của Google YouTube Data API v3."
                        : "Fixed official Google YouTube Data API v3 endpoint."}
                    </FieldDescription>
                  </>
                ) : (
                  <>
                    <Input
                      type="url"
                      value={formBaseUrl}
                      onChange={(e) => setFormBaseUrl(e.target.value)}
                      placeholder={t.baseUrlPlaceholder}
                      required={currentFormDef?.isBaseUrlRequired}
                    />
                    <FieldDescription>
                      {isVi
                        ? "Bắt buộc giao thức https:// công khai hợp lệ (chặn localhost và IP nội bộ)."
                        : "Must be a valid public https:// endpoint."}
                    </FieldDescription>
                  </>
                )}
              </Field>

              {/* Quản lý danh sách mô hình (Chỉ hiển thị cho AI Providers khi Edit) */}
              {currentFormDef?.isAiProvider && editingProvider && (
                <div className="flex flex-col gap-2.5 rounded-lg border border-border/80 bg-muted/20 p-3 mt-1">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-semibold text-foreground">
                        {isVi ? "Danh sách mô hình (Models)" : "AI Models"}
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        {isVi
                          ? "Các mô hình có thể dùng khi sinh kịch bản."
                          : "Models available for scriptwriting."}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={openAddModelDialog}
                      className="h-7 px-2 text-xs"
                    >
                      <Plus className="size-3 mr-1" />
                      <span>{isVi ? "+ Thêm model" : "+ Add model"}</span>
                    </Button>
                  </div>

                  {(formType === "deepseek" || formType === "openai_compatible") && (
                    <ModelListPicker
                      key={editingProvider.id}
                      providerId={editingProvider.id}
                      existingKeys={editingProvider.models.map((model) => model.modelKey)}
                      disabled={isPending || !editingProvider.hasKey || formBaseUrl !== editingProvider.baseUrl || Boolean(formApiKey.trim())}
                      isVi={isVi}
                      onPick={(key) => {
                        openAddModelDialog()
                        setModelFormName(key.slice(0, 100))
                        setModelFormKey(key)
                      }}
                    />
                  )}

                  {editingProvider.models.length === 0 ? (
                    <div className="rounded border border-dashed border-border/80 p-3 text-center text-xs text-muted-foreground">
                      {isVi
                        ? "Chưa có mô hình nào. Vui lòng bấm '+ Thêm model' trước khi sử dụng tại YouTube."
                        : "No models configured. Please add at least one model."}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto pr-1">
                      {editingProvider.models.map((model) => (
                        <div
                          key={model.id}
                          className="flex items-center justify-between rounded-md border border-border/60 bg-background px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold truncate">
                              {model.name}
                            </span>
                            <span className="font-mono text-muted-foreground truncate text-[11px]">
                              ({model.modelKey})
                            </span>
                            {!model.isEnabled && (
                              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                {isVi ? "Đã tắt" : "Disabled"}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleToggleModel(model.id)}
                              className="h-6 px-1.5 text-[11px]"
                              title={
                                model.isEnabled ? "Vô hiệu hóa" : "Kích hoạt"
                              }
                            >
                              {model.isEnabled ? (
                                <span className="text-emerald-600 font-medium">
                                  Bật
                                </span>
                              ) : (
                                <span className="text-muted-foreground">
                                  Tắt
                                </span>
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditModelDialog(model)}
                              className="h-6 px-1.5 text-[11px]"
                            >
                              <Pencil className="size-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setDeleteModelTarget(model)
                                setDeleteModelError(null)
                              }}
                              className="h-6 px-1.5 text-[11px] text-destructive hover:text-destructive"
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Mô hình mặc định khi Tạo mới AI Provider */}
              {currentFormDef?.isAiProvider && !editingProvider && (
                <Field>
                  <FieldLabel>{t.defaultModelLabel}</FieldLabel>
                  <Input
                    type="text"
                    value={formDefaultModel}
                    onChange={(e) => setFormDefaultModel(e.target.value)}
                    placeholder={
                      currentFormDef.defaultModelPlaceholder ??
                      t.defaultModelPlaceholder
                    }
                  />
                  <FieldDescription>
                    {isVi
                      ? "Tên mô hình mặc định sẽ được tạo đầu tiên (ví dụ: deepseek-chat, gpt-4o)."
                      : "First model created for this provider."}
                  </FieldDescription>
                </Field>
              )}

              {/* Description */}
              <Field>
                <FieldLabel>{t.descriptionLabel}</FieldLabel>
                <Input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder={t.descriptionPlaceholder}
                  maxLength={500}
                />
              </Field>
            </FieldGroup>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleCloseDialog(false)}
                disabled={isPending}
              >
                {t.cancelAction}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && (
                  <LoaderCircle className="size-3.5 animate-spin mr-1.5" />
                )}
                <span>
                  {editingProvider ? t.save : t.create}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog: Reveal API Key */}
      <Dialog open={revealConfirmOpen} onOpenChange={setRevealConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eye className="size-4 text-primary" />
              <span>
                {isVi
                  ? "Xác nhận hiển thị API key đã lưu"
                  : "Confirm Reveal API Key"}
              </span>
            </DialogTitle>
            <DialogDescription className="space-y-2 pt-1 text-xs">
              <p>
                {isVi
                  ? "Bạn có muốn hiển thị API key đã lưu? Khóa sẽ được giải mã tạm thời trên giao diện này và không được lưu vào bộ nhớ trình duyệt."
                  : "Are you sure you want to reveal the stored API key? It will be decrypted temporarily in memory."}
              </p>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRevealConfirmOpen(false)}
              disabled={isRevealing}
            >
              {t.cancelAction}
            </Button>
            <Button
              type="button"
              onClick={handleConfirmRevealKey}
              disabled={isRevealing}
            >
              {isRevealing && (
                <LoaderCircle className="size-3.5 animate-spin mr-1.5" />
              )}
              <span>
                {isRevealing
                  ? isVi
                    ? "Đang giải mã..."
                    : "Decrypting..."
                  : isVi
                    ? "Xác nhận hiển thị"
                    : "Confirm Reveal"}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Add / Edit Model */}
      <Dialog open={modelDialogOpen} onOpenChange={setModelDialogOpen}>
        <DialogContent className="max-w-md">
          <form onSubmit={handleSaveModel} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>
                {editingModel
                  ? isVi
                    ? "Chỉnh sửa mô hình"
                    : "Edit Model"
                  : isVi
                    ? "Thêm mô hình mới"
                    : "Add New Model"}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {isVi
                  ? "Tên mô hình hiển thị và chuỗi key định danh gửi vào payload gọi API."
                  : "Model display name and payload identifier key."}
              </DialogDescription>
            </DialogHeader>

            {modelFormError && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="size-4 shrink-0" />
                <span>{modelFormError}</span>
              </div>
            )}

            <FieldGroup className="gap-3">
              <Field>
                <FieldLabel>{isVi ? "Tên mô hình (Name)" : "Model Name"}</FieldLabel>
                <Input
                  type="text"
                  value={modelFormName}
                  onChange={(e) => setModelFormName(e.target.value)}
                  placeholder="Ví dụ: GPT-5, DeepSeek Reasoner"
                  required
                />
              </Field>

              <Field>
                <FieldLabel>{isVi ? "Mã mô hình (Model key)" : "Model Key"}</FieldLabel>
                <Input
                  type="text"
                  value={modelFormKey}
                  onChange={(e) => setModelFormKey(e.target.value)}
                  placeholder="Ví dụ: gpt-5, deepseek-reasoner"
                  className="font-mono text-xs"
                  required
                />
                <FieldDescription className="text-xs">
                  {isVi
                    ? "Giá trị này sẽ được truyền trực tiếp vào tham số `model` khi gửi request."
                    : "This exact value is passed in the `model` parameter of the API request."}
                </FieldDescription>
              </Field>
            </FieldGroup>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModelDialogOpen(false)}
                disabled={isPending}
              >
                {t.cancelAction}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && (
                  <LoaderCircle className="size-3.5 animate-spin mr-1.5" />
                )}
                <span>{isVi ? "Lưu mô hình" : "Save Model"}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog: Delete Model */}
      <Dialog
        open={Boolean(deleteModelTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteModelTarget(null)
            setDeleteModelError(null)
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" />
              <span>
                {isVi ? "Xác nhận xóa mô hình" : "Confirm Delete Model"}
              </span>
            </DialogTitle>
            <DialogDescription className="space-y-2 pt-2 text-xs">
              <p>
                {isVi
                  ? `Bạn có chắc chắn muốn xóa mô hình "${deleteModelTarget?.name}" (${deleteModelTarget?.modelKey})?`
                  : `Are you sure you want to delete model "${deleteModelTarget?.name}"?`}
              </p>
              {deleteModelError && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                  {deleteModelError}
                </div>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteModelTarget(null)
                setDeleteModelError(null)
              }}
              disabled={isPending}
            >
              {t.cancelAction}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteModel}
              disabled={isPending}
            >
              {isPending && (
                <LoaderCircle className="size-3.5 animate-spin mr-1.5" />
              )}
              <span>{t.deleteAction}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog: Delete Provider */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
            setDeleteError(null)
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" />
              <span>{t.confirmDeleteTitle}</span>
            </DialogTitle>
            <DialogDescription className="space-y-2 pt-2 text-xs">
              <p>
                {isVi
                  ? `Bạn có chắc chắn muốn xóa API provider "${deleteTarget?.name}"? Mọi mô hình và cấu hình liên quan sẽ bị xóa vĩnh viễn.`
                  : `Are you sure you want to delete provider "${deleteTarget?.name}"?`}
              </p>
              {deleteError && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                  {deleteError}
                </div>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteTarget(null)
                setDeleteError(null)
              }}
              disabled={isPending}
            >
              {t.cancelAction}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={isPending}
            >
              {isPending && (
                <LoaderCircle className="size-3.5 animate-spin mr-1.5" />
              )}
              <span>{t.deleteAction}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
